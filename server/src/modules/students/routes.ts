import { Router } from 'express';
import crypto from 'node:crypto';
import multer from 'multer';
import ExcelJS from 'exceljs';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { getDb, withTransaction } from '../../db/connection.js';
import { asyncHandler, ok, HttpError } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { uid } from '../../utils/id.js';
import { auditLog } from '../../utils/audit.js';
import { hashPassword } from '../../utils/password.js';
import { config } from '../../config.js';

export const studentsRouter = Router();

studentsRouter.get('/', requireRole('admin', 'examiner'), asyncHandler(async (req, res) => {
  const db = getDb();
  if (req.auth!.role === 'examiner') {
    // examiners only see assigned students
    const rows = db.prepare(`
      SELECT DISTINCT s.* FROM students s
      JOIN examination_assignments ea ON ea.student_id = s.id
      JOIN examiners e ON e.id = ea.examiner_id
      WHERE e.user_id = ? AND s.is_archived = 0
      ORDER BY s.class_name, s.full_name
    `).all(req.auth!.id);
    return ok(res, rows);
  }
  const { q, className, archived } = req.query as any;
  let sql = `SELECT * FROM students WHERE 1=1`;
  const params: any[] = [];
  if (archived !== '1') { sql += ` AND is_archived = 0`; }
  if (q) { sql += ` AND (full_name LIKE ? OR nis LIKE ? OR nisn LIKE ?)`; params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (className) { sql += ` AND class_name = ?`; params.push(className); }
  sql += ` ORDER BY class_name, full_name`;
  ok(res, db.prepare(sql).all(...params));
}));

const studentSchema = z.object({
  nis: z.string().min(1),
  nisn: z.string().optional().nullable(),
  fullName: z.string().min(1),
  className: z.string().min(1),
  concentration: z.string().default('PPLG'),
  academicYearId: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
});

studentsRouter.post('/', requireRole('admin'), asyncHandler(async (req, res) => {
  const body = studentSchema.parse(req.body);
  const db = getDb();
  const id = uid('stu');
  db.prepare(`INSERT INTO students (id, nis, nisn, full_name, class_name, concentration, academic_year_id, phone)
    VALUES (?,?,?,?,?,?,?,?)`).run(id, body.nis, body.nisn || null, body.fullName, body.className, body.concentration, body.academicYearId || null, body.phone || null);
  auditLog({ actorUserId: req.auth!.id, action: 'student.create', entity: 'students', entityId: id, after: body, req });
  ok(res, { id }, 201);
}));

studentsRouter.put('/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const body = studentSchema.partial().parse(req.body);
  const db = getDb();
  const before = db.prepare(`SELECT * FROM students WHERE id=?`).get(req.params.id);
  if (!before) throw new HttpError(404, 'Student not found');
  const fields: string[] = [];
  const params: any[] = [];
  const map: Record<string, string> = { nis: 'nis', nisn: 'nisn', fullName: 'full_name', className: 'class_name', concentration: 'concentration', academicYearId: 'academic_year_id', phone: 'phone' };
  for (const [k, col] of Object.entries(map)) {
    if ((body as any)[k] !== undefined) { fields.push(`${col}=?`); params.push((body as any)[k]); }
  }
  if (!fields.length) return ok(res, { updated: false });
  fields.push(`updated_at=datetime('now')`);
  params.push(req.params.id);
  db.prepare(`UPDATE students SET ${fields.join(', ')} WHERE id=?`).run(...params);
  const after = db.prepare(`SELECT * FROM students WHERE id=?`).get(req.params.id);
  auditLog({ actorUserId: req.auth!.id, action: 'student.update', entity: 'students', entityId: String(req.params.id), before, after, req });
  ok(res, { updated: true });
}));

studentsRouter.delete('/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const db = getDb();
  const before = db.prepare(`SELECT * FROM students WHERE id=?`).get(req.params.id);
  if (!before) throw new HttpError(404, 'Student not found');
  db.prepare(`UPDATE students SET is_archived=1, updated_at=datetime('now') WHERE id=?`).run(req.params.id);
  auditLog({ actorUserId: req.auth!.id, action: 'student.archive', entity: 'students', entityId: String(req.params.id), before, req });
  ok(res, { archived: true });
}));

/* ---------------- Import/Export Excel ---------------- */

studentsRouter.get('/template', requireRole('admin'), asyncHandler(async (_req, res) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Siswa');
  const header = ws.addRow(['NIS*', 'NISN', 'Nama Lengkap*', 'Kelas*', 'Konsentrasi', 'Telepon']);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2545' } };
  ws.addRow(['2024001', '1234567890', 'Contoh Siswa', 'XII PPLG 1', 'PPLG', '081234567890']);
  ws.columns = [{ width: 14 }, { width: 16 }, { width: 28 }, { width: 16 }, { width: 14 }, { width: 18 }];
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="template-import-siswa.xlsx"');
  await wb.xlsx.write(res);
  res.end();
}));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

studentsRouter.post('/import', requireRole('admin'), upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'File Excel belum diunggah');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(req.file.buffer) as any);
  const ws = wb.worksheets[0];
  const db = getDb();
  const inserted: string[] = [];
  const errors: string[] = [];
  const createUsers = String((req.body as any)?.createUsers) === '1';
  const pending: { sid: string; nis: string; nisn: string; fullName: string; className: string; concentration: string; phone: string; passwordHash?: string }[] = [];
  for (let rowNumber = 2; rowNumber <= ws.rowCount; rowNumber++) {
    const row = ws.getRow(rowNumber);
    const nis = String(row.getCell(1).value ?? '').trim();
    const nisn = String(row.getCell(2).value ?? '').trim();
    const fullName = String(row.getCell(3).value ?? '').trim();
    const className = String(row.getCell(4).value ?? '').trim();
    const concentration = String(row.getCell(5).value ?? '').trim() || 'PPLG';
    const phone = String(row.getCell(6).value ?? '').trim();
    if (!nis || !fullName || !className) { errors.push(`Baris ${rowNumber}: NIS, nama, dan kelas wajib diisi`); continue; }
    const exists = db.prepare(`SELECT id FROM students WHERE nis=?`).get(nis);
    if (exists) { errors.push(`Baris ${rowNumber}: NIS ${nis} sudah ada`); continue; }
    pending.push({
      sid: uid('stu'), nis, nisn, fullName, className, concentration, phone,
      passwordHash: createUsers ? await hashPassword(crypto.randomUUID().slice(0, 10)) : undefined,
    });
  }
  withTransaction(() => {
    for (const p of pending) {
      db.prepare(`INSERT INTO students (id,nis,nisn,full_name,class_name,concentration,phone) VALUES (?,?,?,?,?,?,?)`)
        .run(p.sid, p.nis, p.nisn || null, p.fullName, p.className, p.concentration, p.phone || null);
      inserted.push(p.sid);
      if (p.passwordHash) {
        const uidUser = uid('usr');
        db.prepare(`INSERT INTO users (id,role_id,username,password_hash,full_name,phone,must_change_password) VALUES (?,3,?,?,?,?,1)`)
          .run(uidUser, p.nis, p.passwordHash, p.fullName, p.phone || null);
        db.prepare(`INSERT INTO student_users (id,student_id,user_id) VALUES (?,?,?)`).run(uid('stuusr'), p.sid, uidUser);
      }
    }
  });
  auditLog({ actorUserId: req.auth!.id, action: 'student.import', entity: 'students', after: { inserted: inserted.length, errors: errors.length, createUsers }, req });
  ok(res, { inserted: inserted.length, errors });
}));

/* ---------------- Akun siswa & QR ---------------- */

studentsRouter.post('/:id/create-user', requireRole('admin'), asyncHandler(async (req, res) => {
  const db = getDb();
  const student = db.prepare(`SELECT * FROM students WHERE id=?`).get(req.params.id) as any;
  if (!student) throw new HttpError(404, 'Siswa tidak ditemukan');
  const linked = db.prepare(`SELECT user_id FROM student_users WHERE student_id=?`).get(student.id) as any;
  if (linked) throw new HttpError(409, 'Akun siswa sudah dibuat');
  const { password } = z.object({ password: z.string().min(8).max(128) }).parse(req.body || {});
  const passwordHash = await hashPassword(password);
  const userId = uid('usr');
  withTransaction(() => {
    db.prepare(`INSERT INTO users (id,role_id,username,password_hash,full_name,phone,must_change_password) VALUES (?,3,?,?,?,?,1)`)
      .run(userId, student.nis, passwordHash, student.full_name, student.phone || null);
    db.prepare(`INSERT INTO student_users (id,student_id,user_id) VALUES (?,?,?)`).run(uid('stuusr'), student.id, userId);
  });
  auditLog({ actorUserId: req.auth!.id, action: 'student.create_user', entity: 'students', entityId: String(student.id), after: { username: student.nis }, req });
  ok(res, { userId, username: student.nis }, 201);
}));

studentsRouter.get('/:id/qr', requireRole('admin', 'examiner', 'student'), asyncHandler(async (req, res) => {
  const db = getDb();
  const student = db.prepare(`SELECT id,nis,full_name,class_name,photo_path FROM students WHERE id=?`).get(req.params.id) as any;
  if (!student) throw new HttpError(404, 'Siswa tidak ditemukan');
  const assignments = db.prepare(`
    SELECT ea.id AS assignment_id, ea.qr_token, ea.status, es.name AS session_name, et.name AS type_name,
           es.exam_date, es.start_time, es.end_time
    FROM examination_assignments ea
    JOIN examination_sessions es ON es.id=ea.examination_session_id
    JOIN examination_types et ON et.id=es.examination_type_id
    WHERE ea.student_id=? ORDER BY es.exam_date DESC`).all(student.id);
  ok(res, { student, assignments });
}));

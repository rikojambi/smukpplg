import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { getDb, withTransaction } from '../../db/connection.js';
import { asyncHandler, ok, HttpError } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { uid } from '../../utils/id.js';
import { auditLog } from '../../utils/audit.js';

export const examsRouter = Router();

examsRouter.get('/types', asyncHandler(async (_req, res) => {
  ok(res, getDb().prepare(`SELECT * FROM examination_types WHERE is_active=1 ORDER BY name`).all());
}));

examsRouter.get('/sessions', asyncHandler(async (req, res) => {
  const db = getDb();
  const { typeId, status } = req.query as any;
  let sql = `SELECT es.*, et.name as type_name, et.code as type_code, ay.name as academic_year_name, sem.name as semester_name
             FROM examination_sessions es
             JOIN examination_types et ON et.id=es.examination_type_id
             LEFT JOIN academic_years ay ON ay.id=es.academic_year_id
             LEFT JOIN semesters sem ON sem.id=es.semester_id WHERE 1=1`;
  const params: any[] = [];
  if (typeId) { sql += ` AND es.examination_type_id=?`; params.push(typeId); }
  if (status) { sql += ` AND es.status=?`; params.push(status); }
  sql += ` ORDER BY es.created_at DESC`;
  ok(res, db.prepare(sql).all(...params));
}));

const sessionSchema = z.object({
  examinationTypeId: z.string().min(1),
  academicYearId: z.string().optional().nullable(),
  semesterId: z.string().optional().nullable(),
  name: z.string().min(1),
  description: z.string().optional().nullable(),
  examDate: z.string().optional().nullable(),
  startTime: z.string().optional().nullable(),
  endTime: z.string().optional().nullable(),
  durationMinutes: z.number().int().positive().optional().nullable(),
  aggregationMethod: z.enum(['average','weighted','per_competency']).default('average'),
  passScore: z.number().min(0).max(100).default(75),
  instructions: z.string().optional().nullable(),
  presentationMode: z.boolean().optional(),
});

examsRouter.post('/sessions', requireRole('admin'), asyncHandler(async (req, res) => {
  const body = sessionSchema.parse(req.body);
  const id = uid('exs');
  getDb().prepare(`INSERT INTO examination_sessions (id,examination_type_id,academic_year_id,semester_id,name,description,exam_date,start_time,end_time,duration_minutes,aggregation_method,pass_score,instructions,presentation_mode,created_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, body.examinationTypeId, body.academicYearId||null, body.semesterId||null, body.name, body.description||null, body.examDate||null, body.startTime||null, body.endTime||null, body.durationMinutes??null, body.aggregationMethod, body.passScore, body.instructions||null, body.presentationMode?1:0, req.auth!.id);
  auditLog({ actorUserId: req.auth!.id, action: 'exam_session.create', entity: 'examination_sessions', entityId: id, after: body, req });
  ok(res, { id }, 201);
}));

examsRouter.get('/sessions/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const session = db.prepare(`SELECT es.*, et.name as type_name, et.code as type_code FROM examination_sessions es JOIN examination_types et ON et.id=es.examination_type_id WHERE es.id=?`).get(req.params.id);
  if (!session) throw new HttpError(404, 'Session not found');
  const assignments = db.prepare(`
    SELECT ea.*, s.full_name as student_name, s.nis, s.class_name, u.full_name as examiner_name, e.examiner_type
    FROM examination_assignments ea
    JOIN students s ON s.id=ea.student_id
    JOIN examiners e ON e.id=ea.examiner_id
    JOIN users u ON u.id=e.user_id
    WHERE ea.examination_session_id=?
    ORDER BY s.class_name, s.full_name`).all(req.params.id);
  ok(res, { ...session, assignments });
}));

const assignmentSchema = z.object({
  studentId: z.string().min(1),
  examinerId: z.string().min(1),
  projectId: z.string().optional().nullable(),
  examinerWeight: z.number().positive().default(1),
  scheduledAt: z.string().optional().nullable(),
  room: z.string().optional().nullable(),
});

examsRouter.post('/sessions/:id/assignments', requireRole('admin'), asyncHandler(async (req, res) => {
  const body = assignmentSchema.parse(req.body);
  const db = getDb();
  const sess = db.prepare(`SELECT id FROM examination_sessions WHERE id=?`).get(req.params.id);
  if (!sess) throw new HttpError(404, 'Session not found');
  const id = uid('asg');
  const qrToken = crypto.randomBytes(18).toString('hex');
  db.prepare(`INSERT INTO examination_assignments (id,examination_session_id,student_id,examiner_id,project_id,examiner_weight,scheduled_at,room,qr_token)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(id, req.params.id, body.studentId, body.examinerId, body.projectId||null, body.examinerWeight, body.scheduledAt||null, body.room||null, qrToken);
  auditLog({ actorUserId: req.auth!.id, action: 'assignment.create', entity: 'examination_assignments', entityId: id, after: body, req });
  ok(res, { id }, 201);
}));

examsRouter.put('/sessions/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const db = getDb();
  const b = z.object({
    name: z.string().min(1).optional(), description: z.string().optional().nullable(),
    examDate: z.string().optional().nullable(), startTime: z.string().optional().nullable(),
    endTime: z.string().optional().nullable(), durationMinutes: z.number().int().positive().optional().nullable(),
    aggregationMethod: z.enum(['average', 'weighted', 'per_competency']).optional(),
    passScore: z.number().min(0).max(100).optional(), instructions: z.string().optional().nullable(),
    presentationMode: z.boolean().optional(), rubricId: z.string().optional().nullable(),
  }).parse(req.body);
  const before = db.prepare(`SELECT * FROM examination_sessions WHERE id=?`).get(req.params.id);
  if (!before) throw new HttpError(404, 'Sesi tidak ditemukan');
  const map: Record<string, string> = {
    name: 'name', description: 'description', examDate: 'exam_date', startTime: 'start_time', endTime: 'end_time',
    durationMinutes: 'duration_minutes', aggregationMethod: 'aggregation_method', passScore: 'pass_score',
    instructions: 'instructions', presentationMode: 'presentation_mode',
  };
  const fields: string[] = []; const params: any[] = [];
  for (const [k, col] of Object.entries(map)) {
    if ((b as any)[k] !== undefined) {
      fields.push(`${col}=?`);
      params.push(typeof (b as any)[k] === 'boolean' ? ((b as any)[k] ? 1 : 0) : (b as any)[k]);
    }
  }
  if (fields.length) {
    fields.push(`updated_at=datetime('now')`); params.push(req.params.id);
    db.prepare(`UPDATE examination_sessions SET ${fields.join(', ')} WHERE id=?`).run(...params);
  }
  if (b.rubricId) {
    db.prepare(`UPDATE assessment_rubrics SET is_active=CASE WHEN id=? THEN 1 ELSE 0 END WHERE examination_session_id=?`)
      .run(b.rubricId, req.params.id);
    db.prepare(`UPDATE assessment_rubrics SET examination_session_id=? WHERE id=?`).run(req.params.id, b.rubricId);
  }
  auditLog({ actorUserId: req.auth!.id, action: 'exam_session.update', entity: 'examination_sessions', entityId: String(req.params.id), before, after: b, req });
  ok(res, { updated: true });
}));

examsRouter.put('/sessions/:id/status', requireRole('admin'), asyncHandler(async (req, res) => {
  const { status } = z.object({ status: z.enum(['planned', 'ongoing', 'completed', 'cancelled']) }).parse(req.body);
  const db = getDb();
  const before = db.prepare(`SELECT status FROM examination_sessions WHERE id=?`).get(req.params.id) as any;
  if (!before) throw new HttpError(404, 'Sesi tidak ditemukan');
  db.prepare(`UPDATE examination_sessions SET status=?, updated_at=datetime('now') WHERE id=?`).run(status, req.params.id);
  auditLog({ actorUserId: req.auth!.id, action: 'exam_session.status', entity: 'examination_sessions', entityId: String(req.params.id), before, after: { status }, req });
  ok(res, { status });
}));

examsRouter.post('/sessions/:id/assignments/bulk', requireRole('admin'), asyncHandler(async (req, res) => {
  const b = z.object({
    studentIds: z.array(z.string()).min(1), examinerIds: z.array(z.string()).min(1),
    examinerWeight: z.number().positive().default(1), room: z.string().optional().nullable(),
  }).parse(req.body);
  const db = getDb();
  const sess = db.prepare(`SELECT id FROM examination_sessions WHERE id=?`).get(req.params.id);
  if (!sess) throw new HttpError(404, 'Sesi tidak ditemukan');
  let created = 0; let skipped = 0;
  withTransaction(() => {
    const ins = db.prepare(`INSERT OR IGNORE INTO examination_assignments
      (id,examination_session_id,student_id,examiner_id,examiner_weight,room,qr_token)
      VALUES (?,?,?,?,?,?,?)`);
    for (const sid of b.studentIds) for (const eid of b.examinerIds) {
      const r = ins.run(uid('asg'), req.params.id, sid, eid, b.examinerWeight, b.room || null, crypto.randomBytes(18).toString('hex'));
      if (r.changes) created++; else skipped++;
    }
  });
  auditLog({ actorUserId: req.auth!.id, action: 'assignment.bulk_create', entity: 'examination_assignments', entityId: String(req.params.id), after: { created, skipped }, req });
  ok(res, { created, skipped }, 201);
}));

examsRouter.post('/assignments/:id/questions', requireRole('admin'), asyncHandler(async (req, res) => {
  const b = z.object({ questionIds: z.array(z.string()).min(1) }).parse(req.body);
  const db = getDb();
  const assignment = db.prepare(`SELECT id FROM examination_assignments WHERE id=?`).get(req.params.id);
  if (!assignment) throw new HttpError(404, 'Penugasan tidak ditemukan');
  withTransaction(() => {
    const del = db.prepare(`DELETE FROM assignment_questions WHERE assignment_id=?`);
    const ins = db.prepare(`INSERT OR IGNORE INTO assignment_questions (id,assignment_id,question_id,order_index) VALUES (?,?,?,?)`);
    del.run(req.params.id);
    b.questionIds.forEach((qid, i) => ins.run(uid('aqs'), req.params.id, qid, i));
  });
  auditLog({ actorUserId: req.auth!.id, action: 'assignment.set_questions', entity: 'examination_assignments', entityId: String(req.params.id), after: { count: b.questionIds.length }, req });
  ok(res, { assigned: b.questionIds.length });
}));

examsRouter.get('/assignments/:id/questions', asyncHandler(async (req, res) => {
  const rows = getDb().prepare(`
    SELECT q.*, aq.order_index FROM assignment_questions aq
    JOIN technical_questions q ON q.id=aq.question_id
    WHERE aq.assignment_id=? ORDER BY aq.order_index`).all(req.params.id);
  ok(res, rows);
}));

// Check-in peserta oleh penguji: mencocokkan token QR dan mencatat waktu mulai.
examsRouter.post('/checkin/:token', requireRole('examiner', 'admin'), asyncHandler(async (req, res) => {
  const db = getDb();
  const row = db.prepare(`
    SELECT ea.*, es.name AS session_name, et.name AS type_name, s.full_name AS student_name,
           s.nis, s.class_name, u.full_name AS examiner_name, e.user_id AS examiner_user_id
    FROM examination_assignments ea
    JOIN examination_sessions es ON es.id=ea.examination_session_id
    JOIN examination_types et ON et.id=es.examination_type_id
    JOIN students s ON s.id=ea.student_id
    JOIN examiners e ON e.id=ea.examiner_id
    JOIN users u ON u.id=e.user_id
    WHERE ea.qr_token=?`).get(String(req.params.token)) as any;
  if (!row) throw new HttpError(404, 'Token QR tidak dikenal');
  if (req.auth!.role === 'examiner' && row.examiner_user_id !== req.auth!.id) {
    throw new HttpError(403, 'Token ini bukan untuk penugasan Anda');
  }
  if (!row.started_at) {
    db.prepare(`UPDATE examination_assignments SET status='in_progress', started_at=datetime('now'), updated_at=datetime('now') WHERE id=?`).run(row.id);
  }
  auditLog({ actorUserId: req.auth!.id, action: 'assignment.check_in', entity: 'examination_assignments', entityId: row.id, after: { token: String(req.params.token) }, req });
  ok(res, { assignmentId: row.id, studentName: row.student_name, nis: row.nis, className: row.class_name, sessionName: row.session_name, typeName: row.type_name, examinerName: row.examiner_name });
}));

examsRouter.get('/my-assignments', requireRole('examiner'), asyncHandler(async (req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT ea.*, es.name as session_name, es.status as session_status, et.name as type_name, et.code as type_code,
           s.full_name as student_name, s.nis, s.class_name, p.title as project_title, p.report_title, p.application_title
    FROM examination_assignments ea
    JOIN examination_sessions es ON es.id=ea.examination_session_id
    JOIN examination_types et ON et.id=es.examination_type_id
    JOIN students s ON s.id=ea.student_id
    JOIN examiners e ON e.id=ea.examiner_id
    LEFT JOIN projects p ON p.id=ea.project_id
    WHERE e.user_id=?
    ORDER BY ea.scheduled_at IS NULL, ea.scheduled_at, s.full_name`).all(req.auth!.id);
  ok(res, rows);
}));

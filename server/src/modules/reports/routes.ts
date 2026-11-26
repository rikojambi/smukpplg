import { Router } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { getDb } from '../../db/connection.js';
import { asyncHandler, HttpError, ok } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { aggregateSessionResults, competencyMatrix, recommendationFor } from '../../utils/scoring.js';

export const reportsRouter = Router();
reportsRouter.use(requireRole('admin', 'examiner'));

function sheetFromRows(ws: ExcelJS.Worksheet, headers: string[], rows: any[][]) {
  const header = ws.addRow(headers);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2545' } };
  header.alignment = { vertical: 'middle' };
  for (const row of rows) ws.addRow(row);
  ws.columns = headers.map((_, i) => ({ width: Math.max(14, String(headers[i]).length + 4, ...rows.map((r) => String(r[i] ?? '').length + 2)) }));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
}

async function excelResponse(res: any, wb: ExcelJS.Workbook, filename: string) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  await wb.xlsx.write(res);
  res.end();
}

reportsRouter.get('/students', asyncHandler(async (req, res) => {
  const db = getDb();
  const { className } = req.query as any;
  const rows = (className
    ? db.prepare(`SELECT nis, nisn, full_name, class_name, concentration, phone FROM students WHERE is_archived=0 AND class_name=? ORDER BY class_name, full_name`).all(className)
    : db.prepare(`SELECT nis, nisn, full_name, class_name, concentration, phone FROM students WHERE is_archived=0 ORDER BY class_name, full_name`).all()) as any[];
  const wb = new ExcelJS.Workbook();
  sheetFromRows(wb.addWorksheet('Siswa'), ['NIS', 'NISN', 'Nama', 'Kelas', 'Konsentrasi', 'Telepon'],
    rows.map((r) => [r.nis, r.nisn, r.full_name, r.class_name, r.concentration, r.phone]));
  await excelResponse(res, wb, `data-siswa-${new Date().toISOString().slice(0, 10)}.xlsx`);
}));

reportsRouter.get('/session/:id/excel', asyncHandler(async (req, res) => {
  const db = getDb();
  const session = db.prepare(`SELECT es.*, et.name AS type_name FROM examination_sessions es JOIN examination_types et ON et.id=es.examination_type_id WHERE es.id=?`).get(req.params.id) as any;
  if (!session) throw new HttpError(404, 'Sesi tidak ditemukan');
  const results = aggregateSessionResults(String(req.params.id));
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Hasil Penilaian');
  ws.addRow(['Sesi', session.name]).font = { bold: true, size: 14 };
  ws.addRow(['Jenis', session.type_name, 'Tanggal', session.exam_date || '-', 'Metode Agregasi', session.aggregation_method, 'KKM', session.pass_score]);
  ws.addRow([]);
  const start = ws.rowCount + 1;
  const header = ws.addRow(['Kelas', 'Nama Siswa', 'Nilai Akhir', 'Predikat', 'Status', 'Jumlah Penguji', 'Detail Penguji', 'Kompetensi Terendah']);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2545' } };
  for (const r of results) {
    ws.addRow([r.className, r.studentName, r.score, r.predikat, r.status === 'competent' ? 'Kompeten' : 'Belum Kompeten',
      r.examinerCount, r.examiners.map((e) => `${e.examinerName}: ${e.score} (bobot ${e.weight})`).join('; '),
      r.competency.slice(0, 3).map((c) => `${c.code} ${c.percent}%`).join('; ')]);
  }
  ws.columns = [14, 26, 12, 18, 16, 14, 48, 32].map((width) => ({ width }));
  ws.autoFilter = { from: { row: start, column: 1 }, to: { row: start, column: 8 } };

  const ws2 = wb.addWorksheet('Detail Indikator');
  const detail = db.prepare(`
    SELECT s.class_name, s.full_name AS student_name, u.full_name AS examiner_name,
           cs.code AS competency_code, rc.name AS criteria_name, ri.name AS indicator_name,
           sc.score, ROUND((CAST(sc.score AS REAL)/4)*ri.weight,2) AS weighted
    FROM examination_assignments ea
    JOIN students s ON s.id=ea.student_id
    JOIN examiners e ON e.id=ea.examiner_id
    JOIN users u ON u.id=e.user_id
    JOIN assessment_records ar ON ar.assignment_id=ea.id
    JOIN assessment_scores sc ON sc.assessment_record_id=ar.id
    JOIN rubric_indicators ri ON ri.id=sc.indicator_id
    JOIN rubric_criteria rc ON rc.id=ri.criteria_id
    LEFT JOIN competency_standards cs ON cs.id=rc.competency_standard_id
    WHERE ea.examination_session_id=? AND sc.score IS NOT NULL
    ORDER BY s.class_name, s.full_name, rc.order_index, ri.order_index
  `).all(req.params.id) as any[];
  sheetFromRows(ws2, ['Kelas', 'Siswa', 'Penguji', 'Kode Kompetensi', 'Kriteria', 'Indikator', 'Skor (1-4)', 'Nilai Tertimbang'],
    detail.map((r) => [r.class_name, r.student_name, r.examiner_name, r.competency_code, r.criteria_name, r.indicator_name, r.score, r.weighted]));

  const ws3 = wb.addWorksheet('Rekomendasi Remedial');
  const rec = results.flatMap((r) => r.competency.filter((c) => c.percent < Number(session.pass_score))
    .map((c) => [r.className, r.studentName, c.code, c.name, c.percent, recommendationFor(c.code, c.name)]));
  sheetFromRows(ws3, ['Kelas', 'Siswa', 'Kode', 'Kompetensi', 'Penguasaan (%)', 'Rekomendasi'], rec);

  await excelResponse(res, wb, `hasil-${session.type_name}-${String(session.name).replace(/[^\w-]+/g, '_')}.xlsx`);
}));

function pdfHeader(doc: PDFKit.PDFDocument, title: string, subtitle: string) {
  doc.fontSize(16).font('Helvetica-Bold').text(title, { align: 'center' });
  doc.fontSize(10).font('Helvetica').text(subtitle, { align: 'center' }).moveDown();
}

reportsRouter.get('/session/:id/pdf', asyncHandler(async (req, res) => {
  const db = getDb();
  const session = db.prepare(`SELECT es.*, et.name AS type_name FROM examination_sessions es JOIN examination_types et ON et.id=es.examination_type_id WHERE es.id=?`).get(req.params.id) as any;
  if (!session) throw new HttpError(404, 'Sesi tidak ditemukan');
  const results = aggregateSessionResults(String(req.params.id));
  const school = db.prepare(`SELECT value_json FROM system_settings WHERE key='school'`).get() as any;
  const schoolInfo = school ? JSON.parse(school.value_json) : {};
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="laporan-${String(session.name).replace(/[^\w-]+/g, '_')}.pdf"`);
  doc.pipe(res);
  pdfHeader(doc, `LAPORAN HASIL ${session.type_name.toUpperCase()}`, `${schoolInfo.name || 'SMK PPLG'} — ${session.name} — ${session.exam_date || '-'}`);
  const competent = results.filter((r) => r.status === 'competent').length;
  doc.fontSize(9).text(`Jumlah siswa: ${results.length} | Kompeten: ${competent} | Belum kompeten: ${results.length - competent} | KKM: ${session.pass_score}`).moveDown();
  const col = [40, 160, 300, 390, 480, 570, 660];
  doc.font('Helvetica-Bold').text('Kelas', col[0], doc.y, { width: 110 });
  doc.text('Nama Siswa', col[1], doc.y - 12, { width: 130 });
  doc.text('Nilai', col[2], doc.y - 12, { width: 60 });
  doc.text('Predikat', col[3], doc.y - 12, { width: 85 });
  doc.text('Status', col[4], doc.y - 12, { width: 85 });
  doc.text('Penguji', col[5], doc.y - 12, { width: 60 });
  doc.text('Kompetensi Rendah', col[6], doc.y - 12, { width: 150 });
  doc.moveTo(36, doc.y + 4).lineTo(doc.page.width - 36, doc.y + 4).stroke();
  doc.font('Helvetica').fontSize(8);
  for (const r of results) {
    const y = doc.y + 8;
    doc.text(r.className, col[0], y, { width: 110 });
    doc.text(r.studentName, col[1], y, { width: 130 });
    doc.text(String(r.score), col[2], y, { width: 60 });
    doc.text(r.predikat, col[3], y, { width: 85 });
    doc.text(r.status === 'competent' ? 'Kompeten' : 'Belum Kompeten', col[4], y, { width: 85 });
    doc.text(String(r.examinerCount), col[5], y, { width: 60 });
    doc.text(r.competency.slice(0, 2).map((c) => `${c.code} ${c.percent}%`).join(', ') || '-', col[6], y, { width: 150 });
    if (y > doc.page.height - 70) doc.addPage();
  }
  doc.moveDown().fontSize(8).fillColor('#666').text(`Dicetak pada ${new Date().toLocaleString('id-ID')} oleh SIMUK-PPLG`, { align: 'right' });
  doc.end();
}));

reportsRouter.get('/student/:id/pdf', asyncHandler(async (req, res) => {
  const db = getDb();
  const student = db.prepare(`SELECT * FROM students WHERE id=?`).get(req.params.id) as any;
  if (!student) throw new HttpError(404, 'Siswa tidak ditemukan');
  const records = db.prepare(`
    SELECT ar.total_score, ar.predikat, ar.competency_status, ar.status, ar.general_notes, ar.recommendation,
           es.name AS session_name, et.name AS type_name, es.exam_date, es.pass_score
    FROM assessment_records ar
    JOIN examination_assignments ea ON ea.id=ar.assignment_id
    JOIN examination_sessions es ON es.id=ea.examination_session_id
    JOIN examination_types et ON et.id=es.examination_type_id
    WHERE ea.student_id=? AND ar.status IN ('APPROVED','PUBLISHED') AND ar.total_score IS NOT NULL
    ORDER BY es.exam_date DESC`).all(req.params.id) as any[];
  const matrix = (competencyMatrix() as any[]).filter((r) => r.student_id === req.params.id);
  const school = db.prepare(`SELECT value_json FROM system_settings WHERE key='school'`).get() as any;
  const schoolInfo = school ? JSON.parse(school.value_json) : {};
  const doc = new PDFDocument({ size: 'A4', margin: 44 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="laporan-siswa-${String(student.nis).replace(/[^\w-]+/g, '_')}.pdf"`);
  doc.pipe(res);
  pdfHeader(doc, 'LAPORAN KOMPETENSI SISWA', schoolInfo.name || 'SMK PPLG');
  doc.fontSize(11).font('Helvetica-Bold').text(`${student.full_name} (${student.nis})`, { align: 'left' });
  doc.fontSize(9).font('Helvetica').text(`Kelas: ${student.class_name} | Konsentrasi: ${student.concentration}`).moveDown();
  doc.font('Helvetica-Bold').text('Ringkasan Penilaian');
  doc.font('Helvetica').fontSize(9);
  for (const r of records) {
    doc.text(`${r.type_name} — ${r.session_name} (${r.exam_date || '-'})`, { continued: true });
    doc.text(`  Nilai: ${r.total_score} | ${r.predikat} | ${r.competency_status === 'competent' ? 'Kompeten' : 'Belum Kompeten'}`, { align: 'right' });
    if (r.general_notes) doc.text(`Catatan: ${r.general_notes}`);
  }
  if (!records.length) doc.text('Belum ada nilai yang disetujui/dipublikasikan.');
  doc.moveDown().font('Helvetica-Bold').text('Peta Kompetensi');
  doc.font('Helvetica').fontSize(9);
  for (const m of matrix) {
    doc.text(`${m.competency_code} ${m.competency_name}: ${m.percent}%`, { continued: true });
    doc.text(m.percent >= 75 ? 'Kompeten' : 'Perlu remedial', { align: 'right' });
  }
  const remedials = matrix.filter((m) => m.percent < 75);
  if (remedials.length) {
    doc.moveDown().font('Helvetica-Bold').text('Rekomendasi Remedial');
    doc.font('Helvetica').fontSize(9);
    for (const m of remedials) doc.text(`• ${m.competency_code}: ${recommendationFor(m.competency_code, m.competency_name)}`);
  }
  const sign = schoolInfo.signature_name ? `\n\n${schoolInfo.principal ? 'Kepala Sekolah,\n\n' : ''}${schoolInfo.signature_name}` : '';
  doc.moveDown().text(sign, { align: 'right' });
  doc.end();
}));

reportsRouter.get('/analytics/excel', asyncHandler(async (req, res) => {
  const db = getDb();
  const wb = new ExcelJS.Workbook();
  const matrix = competencyMatrix() as any[];
  sheetFromRows(wb.addWorksheet('Peta Kompetensi'), ['Kelas', 'Nama Siswa', 'Kode', 'Kompetensi', 'Penguasaan (%)'],
    matrix.map((r) => [r.class_name, r.full_name, r.competency_code, r.competency_name, r.percent]));
  const rec = matrix.filter((r) => r.percent < 75)
    .map((r) => [r.class_name, r.full_name, r.competency_code, r.competency_name, r.percent, recommendationFor(r.competency_code, r.competency_name)]);
  sheetFromRows(wb.addWorksheet('Rekomendasi'), ['Kelas', 'Nama Siswa', 'Kode', 'Kompetensi', 'Penguasaan (%)', 'Rekomendasi'], rec);
  await excelResponse(res, wb, `analisis-kompetensi-${new Date().toISOString().slice(0, 10)}.xlsx`);
}));

reportsRouter.get('/audit/excel', requireRole('admin'), asyncHandler(async (_req, res) => {
  const rows = getDb().prepare(`
    SELECT a.created_at, u.full_name AS actor, a.action, a.entity, a.entity_id, a.ip, a.before_json, a.after_json
    FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_user_id ORDER BY a.created_at DESC LIMIT 5000`).all() as any[];
  const wb = new ExcelJS.Workbook();
  sheetFromRows(wb.addWorksheet('Audit Log'), ['Waktu', 'Actor', 'Aksi', 'Entitas', 'ID', 'IP', 'Sebelum', 'Sesudah'],
    rows.map((r) => [r.created_at, r.actor, r.action, r.entity, r.entity_id, r.ip, r.before_json, r.after_json]));
  await excelResponse(res, wb, `audit-log-${new Date().toISOString().slice(0, 10)}.xlsx`);
}));

reportsRouter.get('/qr/:assignmentId', asyncHandler(async (req, res) => {
  const db = getDb();
  const assignment = db.prepare(`
    SELECT ea.*, s.full_name AS student_name, s.nis, s.class_name, es.name AS session_name, et.name AS type_name,
           u.full_name AS examiner_name, es.exam_date, es.start_time, es.end_time, ea.qr_token,
           COALESCE(ea.time_limit_minutes, es.duration_minutes) AS duration_minutes
    FROM examination_assignments ea
    JOIN students s ON s.id=ea.student_id
    JOIN examiners e ON e.id=ea.examiner_id
    JOIN users u ON u.id=e.user_id
    JOIN examination_sessions es ON es.id=ea.examination_session_id
    JOIN examination_types et ON et.id=es.examination_type_id
    WHERE ea.id=?`).get(req.params.assignmentId) as any;
  if (!assignment) throw new HttpError(404, 'Penugasan tidak ditemukan');
  if (req.auth!.role === 'examiner' && assignment.examiner_id !== req.auth!.examiner_id) throw new HttpError(403, 'Forbidden');
  let token = assignment.qr_token;
  if (!token) {
    token = `SIMUK-${assignment.id}-${Date.now().toString(36)}`;
    getDb().prepare(`UPDATE examination_assignments SET qr_token=? WHERE id=?`).run(token, assignment.id);
  }
  ok(res, { ...assignment, qrToken: token,
    checkInUrl: `/checkin/${token}`,
    examUrl: `/exam/${assignment.id}`,
  });
}));

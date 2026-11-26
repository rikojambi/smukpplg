import { Router } from 'express';
import { getDb } from '../../db/connection.js';
import { asyncHandler, HttpError, ok } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { aggregateSessionResults, competencyMatrix, recommendationFor } from '../../utils/scoring.js';

export const studentRouter = Router();
studentRouter.use(requireRole('student', 'admin'));

function studentId(req: any): string {
  if (req.auth.role === 'student') return req.auth.student_id || '__none__';
  const id = String(req.query.studentId || '');
  if (!id) throw new HttpError(400, 'studentId wajib diisi untuk admin');
  return id;
}

studentRouter.get('/schedule', asyncHandler(async (req, res) => {
  const sid = studentId(req);
  const db = getDb();
  const rows = db.prepare(`
    SELECT ea.id AS assignment_id, ea.status, ea.scheduled_at, ea.room, ea.started_at, ea.finished_at,
           ea.qr_token, COALESCE(ea.time_limit_minutes, es.duration_minutes) AS duration_minutes,
           es.id AS session_id, es.name AS session_name, es.exam_date, es.start_time, es.end_time,
           es.status AS session_status, es.instructions, es.presentation_mode, es.pass_score,
           et.id AS type_id, et.name AS type_name, et.code AS type_code,
           u.full_name AS examiner_name, p.title AS project_title
    FROM examination_assignments ea
    JOIN examination_sessions es ON es.id=ea.examination_session_id
    JOIN examination_types et ON et.id=es.examination_type_id
    JOIN examiners e ON e.id=ea.examiner_id
    JOIN users u ON u.id=e.user_id
    LEFT JOIN projects p ON p.id=ea.project_id
    WHERE ea.student_id=?
    ORDER BY es.exam_date DESC, ea.scheduled_at DESC`).all(sid);
  ok(res, rows);
}));

studentRouter.get('/results', asyncHandler(async (req, res) => {
  const sid = studentId(req);
  const db = getDb();
  const rows = db.prepare(`
    SELECT ar.id AS record_id, ar.total_score, ar.predikat, ar.competency_status, ar.status,
           ar.general_notes, ar.recommendation, ar.submitted_at, ar.published_at,
           es.id AS session_id, es.name AS session_name, es.exam_date, es.pass_score,
           et.name AS type_name, et.code AS type_code,
           u.full_name AS examiner_name
    FROM assessment_records ar
    JOIN examination_assignments ea ON ea.id=ar.assignment_id
    JOIN examination_sessions es ON es.id=ea.examination_session_id
    JOIN examination_types et ON et.id=es.examination_type_id
    JOIN users u ON u.id=ar.examiner_user_id
    WHERE ea.student_id=? AND ar.status IN ('APPROVED','PUBLISHED') AND ar.total_score IS NOT NULL
    ORDER BY es.exam_date DESC, ar.published_at DESC`).all(sid) as any[];
  const bySession = new Map<string, any>();
  for (const r of rows) {
    let item = bySession.get(r.session_id);
    if (!item) {
      item = { sessionId: r.session_id, sessionName: r.session_name, typeName: r.type_name, typeCode: r.type_code,
        examDate: r.exam_date, passScore: r.pass_score, publishedAt: r.published_at,
        score: 0, predikat: r.predikat, status: r.competency_status, examiners: [], generalNotes: [], recommendations: [] };
      bySession.set(r.session_id, item);
    }
    item.examiners.push({ name: r.examiner_name, score: Number(r.total_score) });
    if (r.general_notes) item.generalNotes.push(r.general_notes);
    if (r.recommendation) item.recommendations.push(r.recommendation);
  }
  const results = Array.from(bySession.values()).map((item) => {
    item.score = Math.round(item.examiners.reduce((a: number, e: any) => a + e.score, 0) / item.examiners.length * 100) / 100;
    return item;
  });
  ok(res, results);
}));

studentRouter.get('/competencies', asyncHandler(async (req, res) => {
  const sid = studentId(req);
  const matrix = (competencyMatrix() as any[]).filter((r) => r.student_id === sid);
  const db = getDb();
  const published = db.prepare(`
    SELECT 1 FROM assessment_records ar
    JOIN examination_assignments ea ON ea.id=ar.assignment_id
    WHERE ea.student_id=? AND ar.status IN ('APPROVED','PUBLISHED') LIMIT 1`).get(sid);
  if (!published) return ok(res, { matrix: [], recommendations: [] });
  ok(res, {
    matrix,
    recommendations: matrix.filter((r) => r.percent < 75).map((r) => ({ ...r, recommendation: recommendationFor(r.competency_code, r.competency_name) })),
  });
}));

studentRouter.get('/remedials', asyncHandler(async (req, res) => {
  const sid = studentId(req);
  ok(res, getDb().prepare(`
    SELECT r.*, es.name AS session_name, u.full_name AS examiner_name
    FROM remediation_records r
    LEFT JOIN examination_sessions es ON es.id=r.examination_session_id
    LEFT JOIN examiners e ON e.id=r.examiner_id
    LEFT JOIN users u ON u.id=e.user_id
    WHERE r.student_id=? ORDER BY r.created_at DESC`).all(sid));
}));

studentRouter.get('/result/:sessionId/results', asyncHandler(async (req, res) => {
  const sid = studentId(req);
  const results = aggregateSessionResults(String(req.params.sessionId));
  ok(res, results.filter((r) => r.studentId === sid));
}));

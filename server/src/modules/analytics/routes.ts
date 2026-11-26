import { Router } from 'express';
import { asyncHandler, HttpError, ok } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { getDb } from '../../db/connection.js';
import { aggregateSessionResults, competencyMatrix, recommendationFor } from '../../utils/scoring.js';

export const analyticsRouter = Router();
analyticsRouter.use(requireRole('admin'));

analyticsRouter.get('/dashboard', asyncHandler(async (req, res) => {
  const db = getDb();
  const { yearId, semesterId, class: className, typeId } = req.query as any;
  const filters: string[] = []; const params: any[] = [];
  if (yearId) { filters.push(`es.academic_year_id=?`); params.push(yearId); }
  if (semesterId) { filters.push(`es.semester_id=?`); params.push(semesterId); }
  if (className) { filters.push(`s.class_name=?`); params.push(className); }
  if (typeId) { filters.push(`es.examination_type_id=?`); params.push(typeId); }
  const where = filters.length ? ` WHERE ${filters.join(' AND ')}` : '';
  const students = (db.prepare(`SELECT COUNT(*) c FROM students WHERE is_archived=0`).get() as any).c;
  const examiners = (db.prepare(`SELECT COUNT(*) c FROM users u JOIN roles r ON r.id=u.role_id WHERE r.name='examiner' AND u.is_active=1`).get() as any).c;
  const sessions = (db.prepare(`SELECT COUNT(*) c FROM examination_sessions${where}`).get(...params) as any).c;
  const ongoing = (db.prepare(`SELECT COUNT(*) c FROM examination_sessions${where}${filters.length ? ' AND' : ' WHERE'} status='ongoing'`).get(...params) as any).c;
  const completed = (db.prepare(`SELECT COUNT(*) c FROM examination_sessions${where}${filters.length ? ' AND' : ' WHERE'} status='completed'`).get(...params) as any).c;
  const records = db.prepare(`
    SELECT ar.total_score, ar.competency_status, ar.status, s.class_name, et.name AS type_name, es.name AS session_name
    FROM assessment_records ar
    JOIN examination_assignments ea ON ea.id=ar.assignment_id
    JOIN students s ON s.id=ea.student_id
    JOIN examination_sessions es ON es.id=ea.examination_session_id
    JOIN examination_types et ON et.id=es.examination_type_id
    ${where}${filters.length ? ' AND' : ' WHERE'} ar.total_score IS NOT NULL
  `).all(...params) as any[];
  const avg = records.length ? Math.round(records.reduce((a, r) => a + Number(r.total_score), 0) / records.length * 100) / 100 : 0;
  const competent = records.filter((r) => r.competency_status === 'competent').length;
  const pending = db.prepare(`
    SELECT COUNT(*) c FROM examination_assignments ea
    LEFT JOIN assessment_records ar ON ar.assignment_id=ea.id
    WHERE (ar.id IS NULL OR ar.status='DRAFT')
  `).get() as any;
  const distribution = [
    { label: 'Belum Kompeten (<60)', count: records.filter((r) => r.total_score < 60).length },
    { label: 'Mulai Berkembang (60-74)', count: records.filter((r) => r.total_score >= 60 && r.total_score < 75).length },
    { label: 'Kompeten (75-89)', count: records.filter((r) => r.total_score >= 75 && r.total_score < 90).length },
    { label: 'Sangat Kompeten (90+)', count: records.filter((r) => r.total_score >= 90).length },
  ];
  const byClass = groupAverage(records, 'class_name');
  const byType = groupAverage(records, 'type_name');
  const competencyRows = competencyMatrix() as any[];
  const competencyAvg = new Map<string, { name: string; sum: number; n: number }>();
  for (const r of competencyRows) {
    const cur = competencyAvg.get(r.competency_code) || { name: r.competency_name, sum: 0, n: 0 };
    cur.sum += r.percent; cur.n++; competencyAvg.set(r.competency_code, cur);
  }
  const competency = Array.from(competencyAvg.entries()).map(([code, v]) => ({ code, name: v.name, mastery: Math.round(v.sum / v.n * 100) / 100 })).sort((a, b) => b.mastery - a.mastery);
  ok(res, {
    stats: {
      students, examiners, sessions, ongoing, completed, avgScore: avg,
      competentPercent: records.length ? Math.round(competent / records.length * 10000) / 100 : 0,
      notCompetentPercent: records.length ? Math.round((records.length - competent) / records.length * 10000) / 100 : 0,
      pendingSubmissions: pending.c,
    },
    distribution, byClass, byType, competency,
    recommendations: competency.filter((c) => c.mastery < 75).slice(0, 6).map((c) => ({ ...c, recommendation: recommendationFor(c.code, c.name) })),
  });
}));

function groupAverage(rows: any[], key: string) {
  const map = new Map<string, { sum: number; n: number }>();
  for (const r of rows) {
    const k = String(r[key] || 'Lainnya');
    const cur = map.get(k) || { sum: 0, n: 0 };
    cur.sum += Number(r.total_score); cur.n++; map.set(k, cur);
  }
  return Array.from(map.entries()).map(([name, v]) => ({ name, avg: Math.round(v.sum / v.n * 100) / 100, count: v.n }));
}

analyticsRouter.get('/competency-matrix', asyncHandler(async (req, res) => {
  ok(res, competencyMatrix(String(req.query.sessionId || '')));
}));

analyticsRouter.get('/students/:studentId', asyncHandler(async (req, res) => {
  const db = getDb();
  const student = db.prepare(`SELECT * FROM students WHERE id=?`).get(req.params.studentId);
  if (!student) throw new HttpError(404, 'Siswa tidak ditemukan');
  const records = db.prepare(`
    SELECT ar.*, es.id AS session_id, es.name AS session_name, et.name AS type_name, ea.id AS assignment_id
    FROM assessment_records ar
    JOIN examination_assignments ea ON ea.id=ar.assignment_id
    JOIN examination_sessions es ON es.id=ea.examination_session_id
    JOIN examination_types et ON et.id=es.examination_type_id
    WHERE ea.student_id=? ORDER BY es.exam_date DESC, ar.created_at DESC
  `).all(req.params.studentId) as any[];
  const matrix = (competencyMatrix() as any[]).filter((r) => r.student_id === req.params.studentId);
  const remedials = db.prepare(`SELECT * FROM remediation_records WHERE student_id=? ORDER BY created_at DESC`).all(req.params.studentId);
  ok(res, { student, records, matrix, remedials,
    recommendations: matrix.filter((r) => r.percent < 75).map((r) => ({ ...r, recommendation: recommendationFor(r.competency_code, r.competency_name) })) });
}));

analyticsRouter.get('/sessions/:sessionId/results', asyncHandler(async (req, res) => {
  ok(res, aggregateSessionResults(String(req.params.sessionId)));
}));

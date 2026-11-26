import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/connection.js';
import { asyncHandler, HttpError, ok } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { uid } from '../../utils/id.js';
import { auditLog } from '../../utils/audit.js';

export const remediationRouter = Router();

remediationRouter.get('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const { studentId, status } = req.query as any;
  let sql = `SELECT r.*, s.full_name AS student_name, s.class_name, e.user_id AS examiner_user_id,
                    u.full_name AS examiner_name, es.name AS session_name
             FROM remediation_records r
             JOIN students s ON s.id=r.student_id
             LEFT JOIN examiners e ON e.id=r.examiner_id
             LEFT JOIN users u ON u.id=e.user_id
             LEFT JOIN examination_sessions es ON es.id=r.examination_session_id WHERE 1=1`;
  const params: any[] = [];
  if (req.auth!.role === 'student') { sql += ` AND s.id=?`; params.push(req.auth!.student_id || '__none__'); }
  if (studentId && req.auth!.role !== 'student') { sql += ` AND r.student_id=?`; params.push(studentId); }
  if (status) { sql += ` AND r.status=?`; params.push(status); }
  sql += ` ORDER BY r.created_at DESC`;
  ok(res, db.prepare(sql).all(...params));
}));

const schema = z.object({
  studentId: z.string().min(1),
  sessionId: z.string().optional().nullable(),
  competencyTarget: z.string().min(1),
  task: z.string().min(1),
  dueDate: z.string().optional().nullable(),
  examinerId: z.string().optional().nullable(),
  scoreBefore: z.number().optional().nullable(),
  scoreAfter: z.number().optional().nullable(),
  status: z.enum(['planned','in_progress','completed','reassessed']).optional(),
  notes: z.string().optional().nullable(),
});

remediationRouter.post('/', requireRole('admin'), asyncHandler(async (req, res) => {
  const b = schema.parse(req.body);
  const id = uid('rem');
  getDb().prepare(`INSERT INTO remediation_records
    (id,student_id,examination_session_id,competency_target,task,due_date,examiner_id,score_before,score_after,status,notes)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id, b.studentId, b.sessionId || null, b.competencyTarget, b.task, b.dueDate || null,
      b.examinerId || null, b.scoreBefore ?? null, b.scoreAfter ?? null, b.status || 'planned', b.notes || null);
  auditLog({ actorUserId: req.auth!.id, action: 'remediation.create', entity: 'remediation_records', entityId: id, after: b, req });
  ok(res, { id }, 201);
}));

remediationRouter.put('/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const b = schema.partial().parse(req.body);
  const db = getDb();
  const before = db.prepare(`SELECT * FROM remediation_records WHERE id=?`).get(req.params.id);
  if (!before) throw new HttpError(404, 'Remedial tidak ditemukan');
  const map: Record<string, string> = {
    studentId: 'student_id', sessionId: 'examination_session_id', competencyTarget: 'competency_target',
    task: 'task', dueDate: 'due_date', examinerId: 'examiner_id', scoreBefore: 'score_before',
    scoreAfter: 'score_after', status: 'status', notes: 'notes',
  };
  const fields: string[] = []; const params: any[] = [];
  for (const [k, col] of Object.entries(map)) {
    if ((b as any)[k] !== undefined) { fields.push(`${col}=?`); params.push((b as any)[k]); }
  }
  if (fields.length) {
    fields.push(`updated_at=datetime('now')`); params.push(req.params.id);
    db.prepare(`UPDATE remediation_records SET ${fields.join(', ')} WHERE id=?`).run(...params);
  }
  auditLog({ actorUserId: req.auth!.id, action: 'remediation.update', entity: 'remediation_records', entityId: String(req.params.id), before, after: b, req });
  ok(res, { updated: true });
}));

remediationRouter.delete('/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const result = getDb().prepare(`DELETE FROM remediation_records WHERE id=?`).run(req.params.id);
  if (!result.changes) throw new HttpError(404, 'Remedial tidak ditemukan');
  ok(res, { deleted: true });
}));

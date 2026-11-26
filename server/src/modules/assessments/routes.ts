import { Router } from 'express';
import { z } from 'zod';
import { getDb, withTransaction } from '../../db/connection.js';
import { asyncHandler, ok, HttpError } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { uid } from '../../utils/id.js';
import { auditLog } from '../../utils/audit.js';
import { emitToAdmins, emitToSession } from '../../realtime/socket.js';
import { computeScores, competencyStatus, aggregateSessionResults } from '../../utils/scoring.js';

export const assessmentsRouter = Router();

function assertCanAccessAssignment(req: any, assignment: any) {
  if (req.auth.role === 'admin') return;
  if (req.auth.role === 'examiner') {
    if (!req.auth.examiner_id || assignment.examiner_id !== req.auth.examiner_id) {
      throw new HttpError(403, 'Anda tidak memiliki akses ke penugasan ini');
    }
    return;
  }
  throw new HttpError(403, 'Forbidden');
}

function assertNotLocked(record: any) {
  if (['APPROVED', 'PUBLISHED'].includes(record.status)) {
    throw new HttpError(409, `Nilai sudah ${record.status} dan terkunci`);
  }
}

// Get or create assessment record for an assignment
assessmentsRouter.get('/assignment/:assignmentId', asyncHandler(async (req, res) => {
  const db = getDb();
  const assignment = db.prepare(`
    SELECT ea.*, es.id as session_id, es.examination_type_id, es.pass_score,
           es.duration_minutes, es.instructions, es.presentation_mode, es.name AS session_name
    FROM examination_assignments ea
    JOIN examination_sessions es ON es.id = ea.examination_session_id
    WHERE ea.id = ?
  `).get(req.params.assignmentId) as any;
  if (!assignment) throw new HttpError(404, 'Assignment not found');
  assertCanAccessAssignment(req, assignment);

  let record = db.prepare(`SELECT * FROM assessment_records WHERE assignment_id=?`).get(assignment.id) as any;
  if (!record) {
    // find rubric: session-specific first, then type
    const rubric = db.prepare(`SELECT id FROM assessment_rubrics WHERE examination_session_id=? AND is_active=1 ORDER BY created_at DESC LIMIT 1`).get(assignment.session_id)
      || db.prepare(`SELECT id FROM assessment_rubrics WHERE examination_type_id=? AND examination_session_id IS NULL AND is_active=1 ORDER BY created_at DESC LIMIT 1`).get(assignment.examination_type_id);
    if (!rubric) throw new HttpError(400, 'Rubrik belum dikonfigurasi untuk sesi/jenis ujian ini');
    const id = uid('asr');
    db.prepare(`INSERT INTO assessment_records (id, assignment_id, rubric_id, examiner_user_id, status) VALUES (?,?,?,?, 'DRAFT')`)
      .run(id, assignment.id, (rubric as any).id, req.auth!.id);
    // pre-create score rows
    const indicators = db.prepare(`SELECT ri.id FROM rubric_indicators ri JOIN rubric_criteria rc ON rc.id=ri.criteria_id WHERE rc.rubric_id=?`).all((rubric as any).id) as any[];
    const ins = db.prepare(`INSERT OR IGNORE INTO assessment_scores (id, assessment_record_id, indicator_id) VALUES (?,?,?)`);
    const trx = db.transaction(() => { for (const ind of indicators) ins.run(uid('scr'), id, ind.id); });
    trx();
    record = db.prepare(`SELECT * FROM assessment_records WHERE id=?`).get(id);
  }

  const rubric = db.prepare(`SELECT * FROM assessment_rubrics WHERE id=?`).get(record.rubric_id) as any;
  const criteria = db.prepare(`SELECT * FROM rubric_criteria WHERE rubric_id=? ORDER BY order_index, rowid`).all(record.rubric_id) as any[];
  for (const c of criteria) {
    c.indicators = db.prepare(`
      SELECT i.*, s.id as score_id, s.score, s.weighted_score, s.notes
      FROM rubric_indicators i
      LEFT JOIN assessment_scores s ON s.indicator_id = i.id AND s.assessment_record_id = ?
      WHERE i.criteria_id = ?
      ORDER BY i.order_index, i.rowid
    `).all(record.id, c.id);
  }
  const comments = db.prepare(`SELECT ec.*, u.full_name as author_name FROM examiner_comments ec JOIN users u ON u.id=ec.examiner_user_id WHERE ec.assessment_record_id=? ORDER BY ec.created_at DESC`).all(record.id);
  const answers = db.prepare(`SELECT * FROM student_answers WHERE assessment_record_id=? ORDER BY created_at`).all(record.id);

  ok(res, { assignment, record, rubric, criteria, comments, answers });
}));

const saveScoresSchema = z.object({
  scores: z.array(z.object({
    indicatorId: z.string(),
    score: z.number().int().min(1).max(4).nullable(),
    notes: z.string().optional().nullable(),
  })),
  generalNotes: z.string().optional().nullable(),
  recommendation: z.string().optional().nullable(),
});

assessmentsRouter.put('/:recordId/scores', requireRole('admin','examiner'), asyncHandler(async (req, res) => {
  const db = getDb();
  const record = db.prepare(`SELECT ar.*, ea.examiner_id, ea.examination_session_id, es.pass_score FROM assessment_records ar JOIN examination_assignments ea ON ea.id=ar.assignment_id JOIN examination_sessions es ON es.id=ea.examination_session_id WHERE ar.id=?`).get(req.params.recordId) as any;
  if (!record) throw new HttpError(404, 'Assessment record not found');
  if (req.auth!.role === 'examiner' && record.examiner_id !== req.auth!.examiner_id) throw new HttpError(403, 'Forbidden');
  assertNotLocked(record);

  const body = saveScoresSchema.parse(req.body);
  const before = { total_score: record.total_score, status: record.status };

  withTransaction(() => {
    const upsert = db.prepare(`
      INSERT INTO assessment_scores (id, assessment_record_id, indicator_id, score, weighted_score, notes, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(assessment_record_id, indicator_id) DO UPDATE SET
        score=excluded.score, weighted_score=excluded.weighted_score, notes=excluded.notes, updated_at=datetime('now')
    `);
    const weightMap = new Map<string, number>();
    const inds = db.prepare(`SELECT ri.id, ri.weight FROM rubric_indicators ri JOIN rubric_criteria rc ON rc.id=ri.criteria_id WHERE rc.rubric_id=?`).all(record.rubric_id) as any[];
    for (const i of inds) weightMap.set(i.id, Number(i.weight));

    for (const s of body.scores) {
      if (!weightMap.has(s.indicatorId)) continue;
      const ws = s.score == null ? null : (s.score / 4) * (weightMap.get(s.indicatorId) || 0);
      upsert.run(uid('scr'), record.id, s.indicatorId, s.score, ws, s.notes ?? null);
    }

    const computed = computeScores(record.id);
    const status = competencyStatus(computed.total, Number(record.pass_score), computed.criticalFail);
    db.prepare(`UPDATE assessment_records SET total_score=?, predikat=?, competency_status=?, general_notes=?, recommendation=?, updated_at=datetime('now') WHERE id=?`)
      .run(computed.hasUnscored ? null : computed.total, computed.hasUnscored ? null : computed.predikat, computed.hasUnscored ? null : status, body.generalNotes ?? record.general_notes, body.recommendation ?? record.recommendation, record.id);
  });

  const after = db.prepare(`SELECT * FROM assessment_records WHERE id=?`).get(record.id);
  auditLog({ actorUserId: req.auth!.id, action: 'assessment.save_scores', entity: 'assessment_records', entityId: record.id, before, after, req });
  emitToAdmins('assessment:updated', { recordId: record.id, assignmentId: record.assignment_id, sessionId: record.examination_session_id });
  emitToSession(record.examination_session_id, 'assessment:updated', { recordId: record.id, assignmentId: record.assignment_id });
  ok(res, { saved: true, record: after });
}));

assessmentsRouter.post('/:recordId/submit', requireRole('admin','examiner'), asyncHandler(async (req, res) => {
  const db = getDb();
  const record = db.prepare(`SELECT ar.*, ea.examiner_id, ea.examination_session_id, ea.id as assignment_id, es.pass_score FROM assessment_records ar JOIN examination_assignments ea ON ea.id=ar.assignment_id JOIN examination_sessions es ON es.id=ea.examination_session_id WHERE ar.id=?`).get(req.params.recordId) as any;
  if (!record) throw new HttpError(404, 'Assessment record not found');
  if (req.auth!.role === 'examiner' && record.examiner_id !== req.auth!.examiner_id) throw new HttpError(403, 'Forbidden');
  if (record.status !== 'DRAFT') throw new HttpError(409, 'Hanya status DRAFT yang dapat disubmit');

  const computed = computeScores(record.id);
  if (computed.hasUnscored) throw new HttpError(400, 'Masih ada indikator yang belum dinilai');
  const status = competencyStatus(computed.total, Number(record.pass_score), computed.criticalFail);

  withTransaction(() => {
    db.prepare(`UPDATE assessment_records SET status='SUBMITTED', total_score=?, predikat=?, competency_status=?, submitted_at=datetime('now'), updated_at=datetime('now') WHERE id=?`)
      .run(computed.total, computed.predikat, status, record.id);
    db.prepare(`UPDATE examination_assignments SET status='submitted', finished_at=COALESCE(finished_at, datetime('now')), updated_at=datetime('now') WHERE id=?`).run(record.assignment_id);
  });
  auditLog({ actorUserId: req.auth!.id, action: 'assessment.submit', entity: 'assessment_records', entityId: record.id, before: { status: record.status }, after: { status: 'SUBMITTED', total_score: computed.total }, req });
  emitToAdmins('assessment:submitted', { recordId: record.id, assignmentId: record.assignment_id, sessionId: record.examination_session_id });
  ok(res, { submitted: true });
}));

const statusSchema = z.object({ status: z.enum(['REVIEWED','APPROVED','PUBLISHED']) });

assessmentsRouter.post('/:recordId/status', requireRole('admin'), asyncHandler(async (req, res) => {
  const { status } = statusSchema.parse(req.body);
  const db = getDb();
  const record = db.prepare(`SELECT ar.*, ea.examination_session_id, ea.id as assignment_id FROM assessment_records ar JOIN examination_assignments ea ON ea.id=ar.assignment_id WHERE ar.id=?`).get(req.params.recordId) as any;
  if (!record) throw new HttpError(404, 'Assessment record not found');
  const allowed: Record<string, string[]> = { REVIEWED: ['SUBMITTED'], APPROVED: ['REVIEWED','SUBMITTED'], PUBLISHED: ['APPROVED'] };
  if (!(allowed[status] || []).includes(record.status)) throw new HttpError(409, `Transisi ${record.status} -> ${status} tidak valid`);
  const before = { status: record.status };
  const now = "datetime('now')";
  const sets: Record<string, string> = {
    REVIEWED: `status='REVIEWED', reviewed_at=${now}`,
    APPROVED: `status='APPROVED', approved_at=${now}, approved_by=@actor, locked_at=${now}`,
    PUBLISHED: `status='PUBLISHED', published_at=${now}, published_by=@actor, locked_at=COALESCE(locked_at,${now})`,
  };
  db.prepare(`UPDATE assessment_records SET ${sets[status]}, updated_at=${now} WHERE id=@id`).run({ id: record.id, actor: req.auth!.id });
  db.prepare(`UPDATE examination_assignments SET status=?, updated_at=${now} WHERE id=?`).run(status.toLowerCase(), record.assignment_id);
  auditLog({ actorUserId: req.auth!.id, action: `assessment.status.${status.toLowerCase()}`, entity: 'assessment_records', entityId: record.id, before, after: { status }, req });
  emitToAdmins('assessment:status', { recordId: record.id, status, sessionId: record.examination_session_id });
  ok(res, { status });
}));

function recordContext(recordId: string | string[]) {
  const row = getDb().prepare(`
    SELECT ar.*, ea.examiner_id, ea.id AS assignment_id, ea.examination_session_id,
           es.name AS session_name, es.pass_score, es.examination_type_id,
           s.full_name AS student_name, s.class_name
    FROM assessment_records ar
    JOIN examination_assignments ea ON ea.id=ar.assignment_id
    JOIN examination_sessions es ON es.id=ea.examination_session_id
    JOIN students s ON s.id=ea.student_id
    WHERE ar.id=?
  `).get(String(recordId)) as any;
  if (!row) throw new HttpError(404, 'Assessment record not found');
  return row;
}

function assertRecordAccess(req: any, record: any) {
  if (req.auth.role === 'admin') return;
  if (req.auth.role === 'examiner' && record.examiner_id === req.auth.examiner_id) return;
  throw new HttpError(403, 'Anda tidak memiliki akses ke penilaian ini');
}

assessmentsRouter.get('/:recordId/breakdown', asyncHandler(async (req, res) => {
  const record = recordContext(req.params.recordId);
  assertRecordAccess(req, record);
  const computed = computeScores(record.id);
  ok(res, { recordId: record.id, ...computed, passScore: Number(record.pass_score),
    status: competencyStatus(computed.total, Number(record.pass_score), computed.criticalFail) });
}));

assessmentsRouter.get('/session/:sessionId/records', asyncHandler(async (req, res) => {
  const db = getDb();
  let sql = `
    SELECT ar.id AS record_id, ar.status, ar.total_score, ar.predikat, ar.competency_status,
           ea.id AS assignment_id, ea.status AS assignment_status, ea.started_at, ea.finished_at,
           s.id AS student_id, s.full_name AS student_name, s.class_name,
           u.full_name AS examiner_name, e.id AS examiner_id
    FROM examination_assignments ea
    JOIN students s ON s.id=ea.student_id
    JOIN examiners e ON e.id=ea.examiner_id
    JOIN users u ON u.id=e.user_id
    LEFT JOIN assessment_records ar ON ar.assignment_id=ea.id
    WHERE ea.examination_session_id=?`;
  const params: any[] = [req.params.sessionId];
  if (req.auth!.role === 'examiner') {
    sql += ` AND e.user_id=?`;
    params.push(req.auth!.id);
  }
  sql += ` ORDER BY s.class_name, s.full_name`;
  ok(res, db.prepare(sql).all(...params));
}));

assessmentsRouter.get('/session/:sessionId/results', requireRole('admin','examiner'), asyncHandler(async (req, res) => {
  ok(res, aggregateSessionResults(String(req.params.sessionId)));
}));

const commentSchema = z.object({ comment: z.string().min(1), visitorQuestionId: z.string().optional().nullable() });

assessmentsRouter.post('/:recordId/comments', asyncHandler(async (req, res) => {
  const record = recordContext(req.params.recordId);
  assertRecordAccess(req, record);
  const body = commentSchema.parse(req.body);
  const id = uid('cmt');
  getDb().prepare(`INSERT INTO examiner_comments (id,assessment_record_id,examiner_user_id,comment) VALUES (?,?,?,?)`)
    .run(id, record.id, req.auth!.id, body.comment);
  auditLog({ actorUserId: req.auth!.id, action: 'assessment.comment.add', entity: 'assessment_records', entityId: record.id, after: { id, comment: body.comment }, req });
  ok(res, { id }, 201);
}));

const answerSchema = z.object({
  answers: z.array(z.object({
    id: z.string().optional(), questionId: z.string().optional().nullable(),
    questionText: z.string().min(1), answerText: z.string().optional().nullable(),
    score: z.number().int().min(1).max(4).nullable().optional(), notes: z.string().optional().nullable(),
  })),
});

assessmentsRouter.put('/:recordId/answers', asyncHandler(async (req, res) => {
  const record = recordContext(req.params.recordId);
  assertRecordAccess(req, record);
  assertNotLocked(record);
  const body = answerSchema.parse(req.body);
  const db = getDb();
  withTransaction(() => {
    const del = db.prepare(`DELETE FROM student_answers WHERE assessment_record_id=? AND id=?`);
    const ins = db.prepare(`INSERT INTO student_answers (id,assessment_record_id,question_id,question_text,answer_text,score,notes) VALUES (?,?,?,?,?,?,?)`);
    for (const a of body.answers) {
      if (a.id) del.run(record.id, a.id);
      ins.run(a.id || uid('ans'), record.id, a.questionId || null, a.questionText, a.answerText || null, a.score ?? null, a.notes || null);
    }
  });
  auditLog({ actorUserId: req.auth!.id, action: 'assessment.answers.save', entity: 'assessment_records', entityId: record.id, after: { count: body.answers.length }, req });
  ok(res, { saved: body.answers.length });
}));

assessmentsRouter.get('/assignment/:assignmentId/questions', asyncHandler(async (req, res) => {
  const db = getDb();
  const assignment = db.prepare(`SELECT ea.*, es.examination_type_id FROM examination_assignments ea JOIN examination_sessions es ON es.id=ea.examination_session_id WHERE ea.id=?`).get(req.params.assignmentId) as any;
  if (!assignment) throw new HttpError(404, 'Assignment not found');
  assertCanAccessAssignment(req, assignment);
  const assigned = db.prepare(`
    SELECT q.* FROM assignment_questions aq JOIN technical_questions q ON q.id=aq.question_id
    WHERE aq.assignment_id=? ORDER BY aq.order_index
  `).all(assignment.id) as any[];
  if (assigned.length) return ok(res, assigned);
  ok(res, db.prepare(`SELECT * FROM technical_questions WHERE is_active=1 ORDER BY level, RANDOM() LIMIT 6`).all());
}));

assessmentsRouter.get('/:recordId/stages', asyncHandler(async (req, res) => {
  const record = recordContext(req.params.recordId);
  assertRecordAccess(req, record);
  ok(res, getDb().prepare(`SELECT * FROM assessment_stage_timings WHERE record_id=? ORDER BY rowid`).all(record.id));
}));

const stageSchema = z.object({ stage: z.string().min(1), action: z.enum(['start','finish']) });

assessmentsRouter.post('/:recordId/stage', asyncHandler(async (req, res) => {
  const record = recordContext(req.params.recordId);
  assertRecordAccess(req, record);
  const { stage, action } = stageSchema.parse(req.body);
  const db = getDb();
  const column = action === 'start' ? 'started_at' : 'finished_at';
  db.prepare(`INSERT INTO assessment_stage_timings (id,record_id,stage,${column}) VALUES (?,?,?,datetime('now'))
    ON CONFLICT(record_id,stage) DO UPDATE SET ${column}=datetime('now')`)
    .run(uid('stm'), record.id, stage);
  if (action === 'start' && record.status === 'DRAFT') {
    db.prepare(`UPDATE examination_assignments SET status='in_progress', started_at=COALESCE(started_at,datetime('now')), updated_at=datetime('now') WHERE id=?`).run(record.assignment_id);
  }
  ok(res, { stage, action, at: new Date().toISOString() });
}));

const unlockSchema = z.object({ reason: z.string().min(3) });

assessmentsRouter.post('/:recordId/unlock', requireRole('admin'), asyncHandler(async (req, res) => {
  const record = recordContext(req.params.recordId);
  const { reason } = unlockSchema.parse(req.body);
  const db = getDb();
  db.prepare(`UPDATE assessment_records SET status='DRAFT', locked_at=NULL, unlocked_at=datetime('now'), unlocked_by=?, unlock_reason=?, updated_at=datetime('now') WHERE id=?`)
    .run(req.auth!.id, reason, record.id);
  db.prepare(`UPDATE examination_assignments SET status='assigned', updated_at=datetime('now') WHERE id=?`).run(record.assignment_id);
  auditLog({ actorUserId: req.auth!.id, action: 'assessment.unlock', entity: 'assessment_records', entityId: record.id, before: { status: record.status }, after: { status: 'DRAFT', reason }, req });
  emitToAdmins('assessment:unlocked', { recordId: record.id, sessionId: record.examination_session_id });
  ok(res, { unlocked: true });
}));

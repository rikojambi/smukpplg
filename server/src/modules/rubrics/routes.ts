import { Router } from 'express';
import { z } from 'zod';
import { getDb, withTransaction } from '../../db/connection.js';
import { asyncHandler, ok, HttpError } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { uid } from '../../utils/id.js';
import { auditLog } from '../../utils/audit.js';

export const rubricsRouter = Router();

rubricsRouter.get('/', asyncHandler(async (req, res) => {
  const { sessionId, typeId } = req.query as any;
  const db = getDb();
  let sql = `SELECT * FROM assessment_rubrics WHERE 1=1`;
  const params: any[] = [];
  if (sessionId) { sql += ` AND examination_session_id=?`; params.push(sessionId); }
  if (typeId) { sql += ` AND examination_type_id=?`; params.push(typeId); }
  sql += ` ORDER BY created_at DESC`;
  ok(res, db.prepare(sql).all(...params));
}));

rubricsRouter.get('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const rubric = db.prepare(`SELECT * FROM assessment_rubrics WHERE id=?`).get(req.params.id) as any;
  if (!rubric) throw new HttpError(404, 'Rubric not found');
  const criteria = db.prepare(`SELECT * FROM rubric_criteria WHERE rubric_id=? ORDER BY order_index, rowid`).all(req.params.id) as any[];
  for (const c of criteria) {
    c.indicators = db.prepare(`SELECT * FROM rubric_indicators WHERE criteria_id=? ORDER BY order_index, rowid`).all(c.id);
  }
  ok(res, { ...rubric, criteria });
}));

const rubricSchema = z.object({
  examinationTypeId: z.string().optional().nullable(),
  examinationSessionId: z.string().optional().nullable(),
  name: z.string().min(1),
  description: z.string().optional().nullable(),
  criteria: z.array(z.object({
    code: z.string().optional().nullable(),
    name: z.string().min(1),
    description: z.string().optional().nullable(),
    weight: z.number().positive(),
    isCritical: z.boolean().optional(),
    minScore: z.number().int().min(1).max(4).optional(),
    indicators: z.array(z.object({
      name: z.string().min(1),
      description: z.string().optional().nullable(),
      weight: z.number().positive(),
      score1Desc: z.string().optional().nullable(),
      score2Desc: z.string().optional().nullable(),
      score3Desc: z.string().optional().nullable(),
      score4Desc: z.string().optional().nullable(),
    })).min(1),
  })).min(1),
});

rubricsRouter.post('/', requireRole('admin'), asyncHandler(async (req, res) => {
  const body = rubricSchema.parse(req.body);
  const totalWeight = body.criteria.reduce((s, c) => s + c.weight, 0);
  if (Math.abs(totalWeight - 100) > 0.01) throw new HttpError(400, `Total bobot kriteria harus 100 (saat ini ${totalWeight})`);
  for (const c of body.criteria) {
    const iw = c.indicators.reduce((s, i) => s + i.weight, 0);
    if (Math.abs(iw - c.weight) > 0.01) throw new HttpError(400, `Total bobot indikator pada "${c.name}" harus sama dengan bobot kriteria (${c.weight}), saat ini ${iw}`);
  }
  const db = getDb();
  const rubricId = uid('rub');
  withTransaction(() => {
    db.prepare(`INSERT INTO assessment_rubrics (id,examination_type_id,examination_session_id,name,description,total_weight) VALUES (?,?,?,?,?,100)`)
      .run(rubricId, body.examinationTypeId||null, body.examinationSessionId||null, body.name, body.description||null);
    body.criteria.forEach((c, ci) => {
      const cid = uid('cri');
      db.prepare(`INSERT INTO rubric_criteria (id,rubric_id,code,name,description,weight,order_index,is_critical,min_score) VALUES (?,?,?,?,?,?,?,?,?)`)
        .run(cid, rubricId, c.code||null, c.name, c.description||null, c.weight, ci, c.isCritical?1:0, c.minScore??1);
      c.indicators.forEach((ind, ii) => {
        db.prepare(`INSERT INTO rubric_indicators (id,criteria_id,name,description,weight,order_index,score1_desc,score2_desc,score3_desc,score4_desc) VALUES (?,?,?,?,?,?,?,?,?,?)`)
          .run(uid('ind'), cid, ind.name, ind.description||null, ind.weight, ii, ind.score1Desc||null, ind.score2Desc||null, ind.score3Desc||null, ind.score4Desc||null);
      });
    });
  });
  auditLog({ actorUserId: req.auth!.id, action: 'rubric.create', entity: 'assessment_rubrics', entityId: rubricId, after: { name: body.name }, req });
  ok(res, { id: rubricId }, 201);
}));

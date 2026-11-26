import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/connection.js';
import { asyncHandler, ok, HttpError } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { uid } from '../../utils/id.js';
import { auditLog } from '../../utils/audit.js';

export const academicRouter = Router();

academicRouter.get('/years', asyncHandler(async (_req, res) => {
  ok(res, getDb().prepare(`SELECT * FROM academic_years ORDER BY name DESC`).all());
}));

academicRouter.post('/years', requireRole('admin'), asyncHandler(async (req, res) => {
  const body = z.object({ name: z.string().min(1), isActive: z.boolean().optional() }).parse(req.body);
  const id = uid('ay');
  const db = getDb();
  if (body.isActive) db.prepare(`UPDATE academic_years SET is_active=0`).run();
  db.prepare(`INSERT INTO academic_years (id,name,is_active) VALUES (?,?,?)`).run(id, body.name, body.isActive ? 1 : 0);
  auditLog({ actorUserId: req.auth!.id, action: 'academic_year.create', entity: 'academic_years', entityId: id, after: body, req });
  ok(res, { id }, 201);
}));

academicRouter.get('/semesters', asyncHandler(async (_req, res) => {
  ok(res, getDb().prepare(`SELECT s.*, ay.name as academic_year_name FROM semesters s JOIN academic_years ay ON ay.id=s.academic_year_id ORDER BY ay.name DESC, s.name`).all());
}));

academicRouter.post('/semesters', requireRole('admin'), asyncHandler(async (req, res) => {
  const body = z.object({ academicYearId: z.string(), name: z.string().min(1), isActive: z.boolean().optional() }).parse(req.body);
  const id = uid('sem');
  const db = getDb();
  if (body.isActive) db.prepare(`UPDATE semesters SET is_active=0`).run();
  db.prepare(`INSERT INTO semesters (id,academic_year_id,name,is_active) VALUES (?,?,?,?)`).run(id, body.academicYearId, body.name, body.isActive ? 1 : 0);
  auditLog({ actorUserId: req.auth!.id, action: 'semester.create', entity: 'semesters', entityId: id, after: body, req });
  ok(res, { id }, 201);
}));

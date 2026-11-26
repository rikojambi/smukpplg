import { Router } from 'express';
import { z } from 'zod';
import { getDb, withTransaction } from '../../db/connection.js';
import { asyncHandler, ok, HttpError } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { uid } from '../../utils/id.js';
import { hashPassword } from '../../utils/password.js';
import { auditLog } from '../../utils/audit.js';

export const examinersRouter = Router();

examinersRouter.get('/', requireRole('admin'), asyncHandler(async (_req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT e.*, u.username, u.full_name, u.email, u.phone, u.is_active
    FROM examiners e JOIN users u ON u.id = e.user_id
    ORDER BY u.full_name
  `).all();
  ok(res, rows);
}));

const createExaminerSchema = z.object({
  username: z.string().min(3),
  password: z.string().min(8),
  fullName: z.string().min(2),
  email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  examinerCode: z.string().optional().nullable(),
  institution: z.string().optional().nullable(),
  position: z.string().optional().nullable(),
  competency: z.string().optional().nullable(),
  examinerType: z.enum(['internal','external','industry','pkl_mentor','competency']).default('internal'),
});

examinersRouter.post('/', requireRole('admin'), asyncHandler(async (req, res) => {
  const body = createExaminerSchema.parse(req.body);
  const db = getDb();
  const exists = db.prepare(`SELECT 1 FROM users WHERE username=?`).get(body.username.toLowerCase());
  if (exists) throw new HttpError(409, 'Username already exists');
  const userId = uid('usr');
  const examinerId = uid('exm');
  const passwordHash = await hashPassword(body.password);
  withTransaction(() => {
    db.prepare(`INSERT INTO users (id, role_id, username, password_hash, full_name, email, phone, is_active)
      VALUES (?, (SELECT id FROM roles WHERE name='examiner'), ?, ?, ?, ?, ?, 1)`)
      .run(userId, body.username.toLowerCase(), passwordHash, body.fullName, body.email || null, body.phone || null);
    db.prepare(`INSERT INTO examiners (id, user_id, examiner_code, institution, position, competency, examiner_type)
      VALUES (?,?,?,?,?,?,?)`)
      .run(examinerId, userId, body.examinerCode || null, body.institution || null, body.position || null, body.competency || null, body.examinerType);
  });
  auditLog({ actorUserId: req.auth!.id, action: 'examiner.create', entity: 'examiners', entityId: examinerId, after: { ...body, password: '[redacted]' }, req });
  ok(res, { id: examinerId, userId }, 201);
}));

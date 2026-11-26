import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/connection.js';
import { asyncHandler, HttpError, ok } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { auditLog } from '../../utils/audit.js';

export const usersRouter = Router();

usersRouter.get('/', requireRole('admin'), asyncHandler(async (_req, res) => {
  const rows = getDb().prepare(`
    SELECT u.id, u.username, u.full_name, u.email, u.phone, u.is_active, u.last_login_at, u.created_at,
           r.name AS role, e.id AS examiner_id, su.student_id
    FROM users u JOIN roles r ON r.id=u.role_id
    LEFT JOIN examiners e ON e.user_id=u.id
    LEFT JOIN student_users su ON su.user_id=u.id
    ORDER BY r.name, u.full_name
  `).all();
  ok(res, rows);
}));

usersRouter.patch('/:id/status', requireRole('admin'), asyncHandler(async (req, res) => {
  const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
  const db = getDb();
  const before = db.prepare(`SELECT id, username, is_active FROM users WHERE id=?`).get(req.params.id) as any;
  if (!before) throw new HttpError(404, 'Pengguna tidak ditemukan');
  db.prepare(`UPDATE users SET is_active=?, updated_at=datetime('now') WHERE id=?`).run(isActive ? 1 : 0, req.params.id);
  if (!isActive) db.prepare(`UPDATE sessions SET revoked_at=datetime('now') WHERE user_id=? AND revoked_at IS NULL`).run(req.params.id);
  auditLog({ actorUserId: req.auth!.id, action: 'user.status', entity: 'users', entityId: String(req.params.id), before, after: { isActive }, req });
  ok(res, { updated: true });
}));

usersRouter.put('/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const b = z.object({
    fullName: z.string().min(2).optional(), email: z.string().email().optional().nullable(),
    phone: z.string().optional().nullable(),
  }).parse(req.body);
  const db = getDb();
  const before = db.prepare(`SELECT id, full_name, email, phone FROM users WHERE id=?`).get(req.params.id);
  if (!before) throw new HttpError(404, 'Pengguna tidak ditemukan');
  const fields: string[] = []; const params: any[] = [];
  if (b.fullName !== undefined) { fields.push(`full_name=?`); params.push(b.fullName); }
  if (b.email !== undefined) { fields.push(`email=?`); params.push(b.email || null); }
  if (b.phone !== undefined) { fields.push(`phone=?`); params.push(b.phone || null); }
  if (fields.length) {
    fields.push(`updated_at=datetime('now')`); params.push(req.params.id);
    db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id=?`).run(...params);
  }
  auditLog({ actorUserId: req.auth!.id, action: 'user.update', entity: 'users', entityId: String(req.params.id), before, after: b, req });
  ok(res, { updated: true });
}));

usersRouter.post('/:id/reset-password', requireRole('admin'), asyncHandler(async (req, res) => {
  const { password } = z.object({ password: z.string().min(8).max(128) }).parse(req.body);
  const db = getDb();
  const user = db.prepare(`SELECT id FROM users WHERE id=?`).get(req.params.id);
  if (!user) throw new HttpError(404, 'Pengguna tidak ditemukan');
  const hash = await hashPassword(password);
  db.prepare(`UPDATE users SET password_hash=?, must_change_password=1, updated_at=datetime('now') WHERE id=?`).run(hash, req.params.id);
  db.prepare(`UPDATE sessions SET revoked_at=datetime('now') WHERE user_id=? AND revoked_at IS NULL`).run(req.params.id);
  auditLog({ actorUserId: req.auth!.id, action: 'user.reset_password', entity: 'users', entityId: String(req.params.id), req });
  ok(res, { reset: true });
}));

usersRouter.post('/change-password', asyncHandler(async (req, res) => {
  const b = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8).max(128) }).parse(req.body);
  const db = getDb();
  const user = db.prepare(`SELECT id, password_hash FROM users WHERE id=?`).get(req.auth!.id) as any;
  if (!user) throw new HttpError(404, 'Pengguna tidak ditemukan');
  if (!(await verifyPassword(b.currentPassword, user.password_hash))) throw new HttpError(400, 'Password lama salah');
  const hash = await hashPassword(b.newPassword);
  db.prepare(`UPDATE users SET password_hash=?, must_change_password=0, updated_at=datetime('now') WHERE id=?`).run(hash, user.id);
  auditLog({ actorUserId: user.id, action: 'user.change_password', entity: 'users', entityId: user.id, req });
  ok(res, { changed: true });
}));

import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { getDb, withTransaction } from '../../db/connection.js';
import { asyncHandler, HttpError, ok } from '../../utils/http.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { uid, hashToken } from '../../utils/id.js';
import { config } from '../../config.js';
import { requireAuth, getSessionCookieName } from '../../middleware/auth.js';
import { auditLog } from '../../utils/audit.js';

export const authRouter = Router();

const setupSchema = z.object({
  username: z.string().min(3).max(50),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(100),
  email: z.string().email().optional().or(z.literal('')),
  setupToken: z.string().optional(),
});

authRouter.get('/setup-status', asyncHandler(async (_req, res) => {
  const db = getDb();
  const row = db.prepare(`SELECT COUNT(*) as c FROM users u JOIN roles r ON r.id=u.role_id WHERE r.name='admin'`).get() as any;
  ok(res, { needsSetup: row.c === 0 });
}));

authRouter.post('/setup', asyncHandler(async (req, res) => {
  const body = setupSchema.parse(req.body);
  if (config.setupToken && body.setupToken !== config.setupToken) {
    throw new HttpError(403, 'Invalid setup token');
  }
  const db = getDb();
  const existing = db.prepare(`SELECT COUNT(*) as c FROM users u JOIN roles r ON r.id=u.role_id WHERE r.name='admin'`).get() as any;
  if (existing.c > 0) throw new HttpError(409, 'Admin already exists');

  const passwordHash = await hashPassword(body.password);
  const userId = uid('usr');
  withTransaction(() => {
    db.prepare(
      `INSERT INTO users (id, role_id, username, password_hash, full_name, email, is_active)
       VALUES (?, (SELECT id FROM roles WHERE name='admin'), ?, ?, ?, ?, 1)`,
    ).run(userId, body.username.toLowerCase(), passwordHash, body.fullName, body.email || null);
  });
  auditLog({ actorUserId: userId, action: 'setup.admin_created', entity: 'users', entityId: userId, req });
  ok(res, { created: true });
}));

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

authRouter.post('/login', asyncHandler(async (req, res) => {
  const body = loginSchema.parse(req.body);
  const db = getDb();
  const user = db.prepare(
    `SELECT u.*, r.name as role FROM users u JOIN roles r ON r.id=u.role_id WHERE u.username = ?`,
  ).get(body.username.toLowerCase()) as any;
  if (!user || !user.is_active) throw new HttpError(401, 'Invalid credentials');
  const valid = await verifyPassword(body.password, user.password_hash);
  if (!valid) throw new HttpError(401, 'Invalid credentials');

  const token = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashToken(token);
  const sessionId = uid('ses');
  const expiresAt = new Date(Date.now() + config.sessionTtlHours * 3600 * 1000).toISOString();
  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, ip, user_agent, expires_at) VALUES (?,?,?,?,?,?)`,
  ).run(sessionId, user.id, tokenHash, req.ip, String(req.headers['user-agent'] || '').slice(0, 255), expiresAt);
  db.prepare(`UPDATE users SET last_login_at=datetime('now'), updated_at=datetime('now') WHERE id=?`).run(user.id);

  res.cookie(getSessionCookieName(), token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd && req.secure,
    maxAge: config.sessionTtlHours * 3600 * 1000,
    path: '/',
  });
  auditLog({ actorUserId: user.id, action: 'auth.login', entity: 'sessions', entityId: sessionId, req });
  ok(res, { user: { id: user.id, username: user.username, full_name: user.full_name, role: user.role } });
}));

authRouter.post('/logout', requireAuth, asyncHandler(async (req, res) => {
  const token = req.cookies?.[getSessionCookieName()];
  if (token) {
    getDb().prepare(`UPDATE sessions SET revoked_at=datetime('now') WHERE token_hash=?`).run(hashToken(token));
  }
  res.clearCookie(getSessionCookieName(), { path: '/' });
  auditLog({ actorUserId: req.auth!.id, action: 'auth.logout', entity: 'sessions', entityId: req.sessionId, req });
  ok(res, { loggedOut: true });
}));

authRouter.get('/me', requireAuth, asyncHandler(async (req, res) => {
  ok(res, { user: req.auth });
}));

// Kartu peserta: data minimal untuk ditampilkan pada halaman check-in publik.
// Tidak memuat nilai, catatan, atau data sensitif lainnya.
authRouter.get('/checkin/:token', asyncHandler(async (req, res) => {
  const row = getDb().prepare(`
    SELECT ea.id AS assignment_id, ea.status, ea.room, ea.scheduled_at,
           es.name AS session_name, es.exam_date, es.start_time, es.end_time,
           et.name AS type_name, s.full_name AS student_name, s.nis, s.class_name,
           u.full_name AS examiner_name
    FROM examination_assignments ea
    JOIN examination_sessions es ON es.id=ea.examination_session_id
    JOIN examination_types et ON et.id=es.examination_type_id
    JOIN students s ON s.id=ea.student_id
    JOIN examiners e ON e.id=ea.examiner_id
    JOIN users u ON u.id=e.user_id
    WHERE ea.qr_token=?`).get(String(req.params.token));
  if (!row) throw new HttpError(404, 'Token QR tidak dikenal');
  ok(res, row);
}));

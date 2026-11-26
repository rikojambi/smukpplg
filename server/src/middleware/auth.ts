import type { NextFunction, Request, Response } from 'express';
import { getDb } from '../db/connection.js';
import { hashToken } from '../utils/id.js';
import { HttpError } from '../utils/http.js';

export type AuthUser = {
  id: string;
  role: 'admin' | 'examiner' | 'student';
  username: string;
  full_name: string;
  examiner_id?: string | null;
  student_id?: string | null;
};

declare global {
  namespace Express {
    interface Request {
      auth?: AuthUser;
      sessionId?: string;
    }
  }
}

const COOKIE_NAME = 'simuk_session';

export function getSessionCookieName() {
  return COOKIE_NAME;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return next(new HttpError(401, 'Authentication required'));
  const db = getDb();
  const row = db
    .prepare(
      `SELECT s.id as session_id, s.expires_at, s.revoked_at, u.id, u.username, u.full_name, u.is_active, r.name as role,
              e.id as examiner_id, su.student_id as student_id
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN examiners e ON e.user_id = u.id
       LEFT JOIN student_users su ON su.user_id = u.id
       WHERE s.token_hash = ?`,
    )
    .get(hashToken(token)) as any;
  if (!row) return next(new HttpError(401, 'Invalid session'));
  if (row.revoked_at) return next(new HttpError(401, 'Session revoked'));
  if (new Date(row.expires_at).getTime() < Date.now()) return next(new HttpError(401, 'Session expired'));
  if (!row.is_active) return next(new HttpError(403, 'Account disabled'));
  req.auth = {
    id: row.id,
    role: row.role,
    username: row.username,
    full_name: row.full_name,
    examiner_id: row.examiner_id,
    student_id: row.student_id,
  };
  req.sessionId = row.session_id;
  next();
}

export function requireRole(...roles: AuthUser['role'][]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(new HttpError(401, 'Authentication required'));
    if (!roles.includes(req.auth.role)) return next(new HttpError(403, 'Forbidden'));
    next();
  };
}

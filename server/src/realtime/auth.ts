import type { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import { getDb } from '../db/connection.js';
import { hashToken } from '../utils/id.js';
import { getSessionCookieName } from '../middleware/auth.js';

// Minimal middleware for Socket.IO engine.use; parses cookies and attaches auth.
const parseCookies = cookieParser();

export function socketAuthMiddleware(req: any, res: any, next: any) {
  parseCookies(req, res, () => {
    const token = req.cookies?.[getSessionCookieName()];
    if (!token) { req.auth = null; return next(); }
    try {
      const db = getDb();
      const row = db
        .prepare(
          `SELECT s.id as session_id, s.expires_at, s.revoked_at, u.id, u.username, u.full_name, u.is_active, r.name as role,
                  e.id as examiner_id, su.student_id as student_id
           FROM sessions s JOIN users u ON u.id=s.user_id JOIN roles r ON r.id=u.role_id
           LEFT JOIN examiners e ON e.user_id=u.id
           LEFT JOIN student_users su ON su.user_id=u.id
           WHERE s.token_hash=?`,
        )
        .get(hashToken(token)) as any;
      if (!row || row.revoked_at || !row.is_active || new Date(row.expires_at).getTime() < Date.now()) {
        req.auth = null;
      } else {
        req.auth = { id: row.id, role: row.role, username: row.username, full_name: row.full_name, examiner_id: row.examiner_id, student_id: row.student_id };
      }
    } catch {
      req.auth = null;
    }
    next();
  });
}

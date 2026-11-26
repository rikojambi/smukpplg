import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../../db/connection.js';
import { asyncHandler, ok } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { auditLog } from '../../utils/audit.js';

export const settingsRouter = Router();

settingsRouter.get('/', asyncHandler(async (_req, res) => {
  const rows = getDb().prepare(`SELECT key, value_json, updated_at FROM system_settings`).all() as any[];
  const data: Record<string, unknown> = {};
  for (const r of rows) { try { data[r.key] = JSON.parse(r.value_json); } catch { data[r.key] = r.value_json; } }
  ok(res, data);
}));

settingsRouter.put('/:key', requireRole('admin'), asyncHandler(async (req, res) => {
  const key = z.string().min(1).parse(req.params.key);
  const value = req.body?.value ?? req.body;
  const db = getDb();
  const before = db.prepare(`SELECT value_json FROM system_settings WHERE key=?`).get(key) as any;
  db.prepare(`INSERT INTO system_settings(key,value_json,updated_at) VALUES (?,?,datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_at=datetime('now')`).run(key, JSON.stringify(value));
  auditLog({ actorUserId: req.auth!.id, action: 'settings.update', entity: 'system_settings', entityId: key, before: before?.value_json, after: value, req });
  ok(res, { key, value });
}));

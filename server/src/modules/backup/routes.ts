import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { asyncHandler, ok, HttpError } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { config } from '../../config.js';
import { getDb } from '../../db/connection.js';
import { uid } from '../../utils/id.js';
import { auditLog } from '../../utils/audit.js';

export const backupRouter = Router();
backupRouter.use(requireRole('admin'));

function ensureBackupDir() { fs.mkdirSync(config.backupDir, { recursive: true }); }

backupRouter.get('/', asyncHandler(async (_req, res) => {
  const rows = getDb().prepare(`SELECT b.*, u.full_name as created_by_name FROM backup_logs b LEFT JOIN users u ON u.id=b.created_by ORDER BY b.created_at DESC LIMIT 100`).all();
  ok(res, rows);
}));

backupRouter.post('/run', asyncHandler(async (req, res) => {
  ensureBackupDir();
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(config.backupDir, `simuk-backup-${ts}.db`);
  const id = uid('bkp');
  try {
    await getDb().backup(file);
    const size = fs.statSync(file).size;
    getDb().prepare(`INSERT INTO backup_logs (id,file_path,file_size,status,message,created_by) VALUES (?,?,?,?,?,?)`)
      .run(id, file, size, 'success', 'Manual backup', req.auth!.id);
    auditLog({ actorUserId: req.auth!.id, action: 'backup.run', entity: 'backup_logs', entityId: id, after: { file, size }, req });
    ok(res, { id, file, size });
  } catch (e: any) {
    getDb().prepare(`INSERT INTO backup_logs (id,file_path,status,message,created_by) VALUES (?,?,?,?,?)`)
      .run(id, file, 'failed', e?.message || String(e), req.auth!.id);
    throw new HttpError(500, 'Backup failed', e?.message);
  }
}));

backupRouter.post('/restore', asyncHandler(async (req, res) => {
  const filePath = String(req.body?.filePath || '');
  if (!filePath) throw new HttpError(400, 'filePath required');
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) throw new HttpError(404, 'Backup file not found');
  // Safety: backup before restore
  ensureBackupDir();
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const safety = path.join(config.backupDir, `pre-restore-${ts}.db`);
  await getDb().backup(safety);
  // Close, copy, reopen - handled at process level; here we respond with instruction.
  auditLog({ actorUserId: req.auth!.id, action: 'backup.restore_requested', entity: 'backup_logs', entityId: resolved, after: { safety }, req });
  ok(res, { ok: true, message: 'Safety backup dibuat. Hentikan server, ganti file DB dengan backup terpilih, lalu jalankan server kembali.', safetyBackup: safety, restoreFrom: resolved });
}));

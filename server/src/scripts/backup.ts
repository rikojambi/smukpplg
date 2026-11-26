import fs from 'node:fs';
import path from 'node:path';
import { initDb, getDb, closeDb } from '../db/connection.js';
import { migrate } from '../db/migrate.js';
import { config } from '../config.js';
import { uid } from '../utils/id.js';

async function main() {
  initDb();
  migrate();
  fs.mkdirSync(config.backupDir, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(config.backupDir, `simuk-backup-${ts}.db`);
  const id = uid('bkp');
  try {
    await getDb().backup(file);
    const size = fs.statSync(file).size;
    getDb().prepare(`INSERT INTO backup_logs (id,file_path,file_size,status,message) VALUES (?,?,?,?,?)`).run(id, file, size, 'success', 'CLI backup');
    console.log(`[backup] success: ${file} (${size} bytes)`);
  } catch (e: any) {
    getDb().prepare(`INSERT INTO backup_logs (id,file_path,status,message) VALUES (?,?,?,?)`).run(id, file, 'failed', e?.message || String(e));
    console.error('[backup] failed', e);
    process.exitCode = 1;
  } finally {
    closeDb();
  }
}

main();

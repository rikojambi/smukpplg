import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDb, getDb } from './connection.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Saat dijalankan dari dist/, SQL tidak ikut di-compile tsc. Cari dulu salinan
// di dist, lalu jatuhkan ke sumber bila belum disalin oleh build script.
const migrationCandidates = [
  path.join(__dirname, 'migrations'),
  path.resolve(__dirname, '../../src/db/migrations'),
];
const migrationsDir = migrationCandidates.find((dir) => fs.existsSync(dir)) || migrationCandidates[0];

export function migrate(): void {
  const db = initDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const applied = new Set(
    db.prepare('SELECT name FROM _migrations ORDER BY id').all().map((r: any) => r.name as string),
  );

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const run = db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO _migrations (name) VALUES (?)').run(file);
    });
    run();
    console.log(`[migrate] applied ${file}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  migrate();
  console.log('[migrate] done');
  getDb().close();
}

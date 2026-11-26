import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..');

function num(val: string | undefined, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: num(process.env.PORT, 3000),
  host: process.env.HOST || '0.0.0.0',
  dbPath: path.resolve(serverRoot, process.env.DB_PATH || './data/simuk.db'),
  backupDir: path.resolve(serverRoot, process.env.BACKUP_DIR || './backups'),
  uploadDir: path.resolve(serverRoot, process.env.UPLOAD_DIR || '../uploads'),
  sessionSecret: process.env.SESSION_SECRET || 'dev-insecure-change-me',
  sessionTtlHours: num(process.env.SESSION_TTL_HOURS, 12),
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  setupToken: process.env.SETUP_TOKEN || '',
  isProd: process.env.NODE_ENV === 'production',
};

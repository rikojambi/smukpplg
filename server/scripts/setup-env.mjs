import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(root, '.env');
const examplePath = path.join(root, '.env.example');

if (!fs.existsSync(envPath)) {
  fs.copyFileSync(examplePath, envPath);
  console.log('[env] server/.env dibuat dari .env.example');
}

let content = fs.readFileSync(envPath, 'utf8');
if (content.includes('SESSION_SECRET=change-this')) {
  const secret = crypto.randomBytes(32).toString('hex');
  content = content.replace(/SESSION_SECRET=.*/, `SESSION_SECRET=${secret}`);
  fs.writeFileSync(envPath, content);
  console.log('[env] SESSION_SECRET bawaan diganti dengan nilai acak');
} else {
  console.log('[env] SESSION_SECRET sudah dikonfigurasi');
}

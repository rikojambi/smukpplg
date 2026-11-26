import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const from = path.join(root, 'src', 'db', 'migrations');
const to = path.join(root, 'dist', 'db', 'migrations');

fs.mkdirSync(to, { recursive: true });
const files = fs.readdirSync(from).filter((file) => file.endsWith('.sql'));
for (const file of files) {
  fs.copyFileSync(path.join(from, file), path.join(to, file));
}
console.log(`[copy-assets] ${files.length} file migrasi disalin ke dist/db/migrations`);

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';

export type TestCtx = {
  base: string;
  tmp: string;
  cookies: Map<string, string>;
  request: (method: string, url: string, body?: unknown, opts?: { cookie?: string; raw?: boolean }) => Promise<{ status: number; json: any; text: string; buffer: Buffer; headers: Headers }>;
  close: () => Promise<void>;
};

export async function setupTestApp(): Promise<TestCtx> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'simuk-test-'));
  process.env.DB_PATH = path.join(tmp, 'test.db');
  process.env.BACKUP_DIR = path.join(tmp, 'backups');
  process.env.UPLOAD_DIR = path.join(tmp, 'uploads');
  process.env.SESSION_SECRET = 'test-only-secret';
  process.env.NODE_ENV = 'test';
  process.env.SETUP_TOKEN = '';

  const { initDb, closeDb } = await import('../src/db/connection.js');
  const { migrate } = await import('../src/db/migrate.js');
  const { seed } = await import('../src/db/seed.js');
  const { createApp } = await import('../src/app.js');

  initDb();
  migrate();
  seed();
  const app = createApp();
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Failed to bind test server');
  const base = `http://127.0.0.1:${address.port}`;

  const cookies = new Map<string, string>();
  const cookieHeader = () => Array.from(cookies.entries()).map(([k, v]) => `${k}=${v}`).join('; ');

  const request: TestCtx['request'] = async (method, url, body, opts) => {
    const headers: Record<string, string> = {};
    const cookie = opts?.cookie ?? cookieHeader();
    if (cookie) headers.cookie = cookie;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(`${base}${url}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie && !opts?.cookie) {
      const pair = setCookie.split(';')[0];
      const [k, v] = pair.split('=');
      if (k && v) cookies.set(k, v);
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    const text = buffer.toString('utf8');
    let json: any = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* binary */ }
    return { status: res.status, json, text, buffer, headers: res.headers };
  };

  const close = async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    closeDb();
    fs.rmSync(tmp, { recursive: true, force: true });
  };

  return { base, tmp, cookies, request, close };
}

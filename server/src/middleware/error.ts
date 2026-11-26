import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../utils/http.js';
import { ZodError } from 'zod';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({ ok: false, error: 'Validation error', details: err.flatten() });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ ok: false, error: err.message, details: err.details });
  }
  const code = (err as any)?.code;
  if (code === 'SQLITE_CONSTRAINT_UNIQUE' || code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
    return res.status(409).json({ ok: false, error: 'Data sudah ada (duplikat)' });
  }
  if (typeof code === 'string' && code.startsWith('SQLITE_CONSTRAINT')) {
    return res.status(400).json({ ok: false, error: 'Data tidak memenuhi batasan database' });
  }
  console.error('[error]', err);
  return res.status(500).json({ ok: false, error: 'Internal server error' });
}

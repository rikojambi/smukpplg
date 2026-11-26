import { Server as IOServer } from 'socket.io';
import type { Server as HttpServer } from 'node:http';
import type { RequestHandler } from 'express';
import { config } from '../config.js';
import { getDb } from '../db/connection.js';

let io: IOServer | null = null;

export function initSocket(httpServer: HttpServer, sessionMiddleware: RequestHandler) {
  io = new IOServer(httpServer, {
    cors: {
      origin: config.corsOrigins.length ? config.corsOrigins : true,
      credentials: true,
    },
  });

  io.engine.use((req: any, res: any, next: any) => {
    sessionMiddleware(req, res, next);
  });

  io.on('connection', (socket) => {
    const req = socket.request as any;
    const auth = req.auth;
    if (auth?.id) socket.join(`user:${auth.id}`);
    if (auth?.role) socket.join(`role:${auth.role}`);

    socket.on('auth:join', (payload: { sessionIds?: string[] }) => {
      const sessionIds = Array.isArray(payload?.sessionIds) ? payload.sessionIds : [];
      if (!auth?.id) return;
      for (const sid of sessionIds) {
        if (typeof sid !== 'string' || !sid) continue;
        if (auth.role === 'admin') {
          socket.join(`session:${sid}`);
          continue;
        }
        if (auth.role === 'examiner' && auth.examiner_id) {
          const row = getDb().prepare(
            `SELECT 1 FROM examination_assignments WHERE examination_session_id=? AND examiner_id=? LIMIT 1`,
          ).get(sid, auth.examiner_id);
          if (row) socket.join(`session:${sid}`);
        }
      }
    });
  });

  return io;
}

export function getIO(): IOServer | null {
  return io;
}

export function emitToAdmins(event: string, data: unknown) {
  io?.to('role:admin').emit(event, data);
}

export function emitToSession(sessionId: string, event: string, data: unknown) {
  io?.to(`session:${sessionId}`).emit(event, data);
}

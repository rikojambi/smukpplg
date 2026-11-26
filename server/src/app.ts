import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { errorHandler } from './middleware/error.js';
import { authRouter } from './modules/auth/routes.js';
import { requireAuth } from './middleware/auth.js';
import { usersRouter } from './modules/users/routes.js';
import { studentsRouter } from './modules/students/routes.js';
import { examinersRouter } from './modules/examiners/routes.js';
import { academicRouter } from './modules/academic/routes.js';
import { examsRouter } from './modules/exams/routes.js';
import { rubricsRouter } from './modules/rubrics/routes.js';
import { assessmentsRouter } from './modules/assessments/routes.js';
import { settingsRouter } from './modules/settings/routes.js';
import { backupRouter } from './modules/backup/routes.js';
import { masterRouter } from './modules/master/routes.js';
import { analyticsRouter } from './modules/analytics/routes.js';
import { remediationRouter } from './modules/remediation/routes.js';
import { reportsRouter } from './modules/reports/routes.js';
import { studentRouter } from './modules/student/routes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin) return cb(null, true); // same-origin / curl / mobile webview
        if (config.corsOrigins.length === 0) return cb(null, true); // LAN dev default
        if (config.corsOrigins.includes(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
    }),
  );

  fs.mkdirSync(config.uploadDir, { recursive: true });
  app.use('/uploads', express.static(config.uploadDir));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, data: { status: 'ok', time: new Date().toISOString() } });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/users', requireAuth, usersRouter);
  app.use('/api/students', requireAuth, studentsRouter);
  app.use('/api/examiners', requireAuth, examinersRouter);
  app.use('/api/academic', requireAuth, academicRouter);
  app.use('/api/exams', requireAuth, examsRouter);
  app.use('/api/rubrics', requireAuth, rubricsRouter);
  app.use('/api/assessments', requireAuth, assessmentsRouter);
  app.use('/api/settings', requireAuth, settingsRouter);
  app.use('/api/backup', requireAuth, backupRouter);
  app.use('/api/master', requireAuth, masterRouter);
  app.use('/api/analytics', requireAuth, analyticsRouter);
  app.use('/api/remediation', requireAuth, remediationRouter);
  app.use('/api/reports', requireAuth, reportsRouter);
  app.use('/api/student', requireAuth, studentRouter);

  // Serve built client in production
  const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}

import http from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { initDb } from './db/connection.js';
import { migrate } from './db/migrate.js';
import { initSocket } from './realtime/socket.js';
import { socketAuthMiddleware } from './realtime/auth.js';

async function main() {
  initDb();
  migrate();

  const app = createApp();
  const server = http.createServer(app);
  initSocket(server, socketAuthMiddleware);

  server.listen(config.port, config.host, () => {
    console.log(`[simuk-pplg] server listening on http://${config.host}:${config.port}`);
    console.log(`[simuk-pplg] env=${config.env} db=${config.dbPath}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});

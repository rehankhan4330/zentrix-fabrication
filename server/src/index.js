import { config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { createApp } from './app.js';
import { ensureAdminFromEnv } from './services/adminBootstrap.js';
import { getMailer } from './services/mailer.js';

async function main() {
  await connectDb();
  await ensureAdminFromEnv().catch((err) => console.warn('[admin] auto-create failed:', err.message));
  console.log(`[mailer] ${getMailer().describe()}`);
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[server] Zentrix API listening on http://localhost:${config.port} (${config.env})`);
  });

  const shutdown = async (signal) => {
    console.log(`[server] ${signal} received, shutting down`);
    server.close();
    await disconnectDb().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[server] failed to start:', err.message);
  process.exit(1);
});

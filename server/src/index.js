import { config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { createApp } from './app.js';
import { ensureAdminFromEnv } from './services/adminBootstrap.js';
import { getMailer } from './services/mailer.js';
import { describeStorage } from './services/cloudinary.js';
import { ensureDefaultAlbums } from './models/Album.js';

async function main() {
  await connectDb();
  await ensureDefaultAlbums()
    .then((n) => n && console.log(`[gallery] created ${n} default albums (unpublished until they have photos)`))
    .catch((err) => console.warn('[gallery] default albums not created:', err.message));
  await ensureAdminFromEnv().catch((err) => console.warn('[admin] auto-create failed:', err.message));
  console.log(`[mailer] ${getMailer().describe()}`);
  console.log(`[uploads] ${describeStorage()}`);
  if (config.isProd && !config.cloudinary.enabled) {
    console.warn(
      `[uploads] WARNING: Cloudinary ${config.cloudinary.problem}. Project photos are saved on the local disk and are LOST on ` +
        'every Render redeploy. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.'
    );
  }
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

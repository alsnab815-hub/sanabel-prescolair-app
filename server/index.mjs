import { openConfiguredDatabase } from './database.mjs';
import { createSanabelServer } from './app.mjs';
import { sanitizeErrorForLog } from './security.mjs';

const port = Number(process.env.PORT || process.env.SANABEL_API_PORT || 3001);
const host =
  process.env.HOST ||
  (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');

async function main() {
  const configured = await openConfiguredDatabase();
  const server = createSanabelServer(configured.db);

  server.listen(port, host, () => {
    console.log(
      `[SANABEL] Server running on http://${host}:${port} (driver: ${configured.driver})`
    );
  });

  const shutdown = async () => {
    server.close();
    await configured.close().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[SANABEL] Startup failed:', sanitizeErrorForLog(err));
  process.exit(1);
});

import { createApp } from './app';
import { config } from './config';
import { closeDb, getDb, runMigrations, seedDatabaseIfEmpty } from './db';
import { logger } from './logger';
import { startSimulationEngine, stopSimulationEngine } from './simulation/engine';

async function main() {
  const db = getDb();
  runMigrations(db);
  seedDatabaseIfEmpty(db);
  startSimulationEngine();

  const app = createApp();
  const server = app.listen(config.port, () => {
    logger.info({ port: config.port, env: config.nodeEnv }, 'Campus Pool server listening');
  });

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Shutting down Campus Pool gracefully...');
    stopSimulationEngine();
    server.close(() => {
      closeDb();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error({ err }, 'Fatal startup error');
  process.exit(1);
});

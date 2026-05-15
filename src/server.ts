import { createApp } from './app';
import { env } from './config/env';
import { checkDatabaseConnection, pool } from './shared/db/pool';
import { logger } from './shared/logger/logger';

async function bootstrap(): Promise<void> {
  await checkDatabaseConnection();

  const app    = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`🚀 RJ-Fintech server running on port ${env.PORT}`, { env: env.NODE_ENV });
  });

  const shutdown = async (signal: string) => {
    logger.info(`Shutdown signal received — closing server gracefully`, { signal });

    server.close(async () => {
      logger.info('HTTP server closed');
      try {
        await pool.end();
        logger.info('Database pool closed');
      } catch (err) {
        logger.error('Error closing DB pool', { err: String(err) });
      }
      process.exit(0);
    });

    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10_000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception — shutting down', { err: String(err) });
    process.exit(1);
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection — shutting down', { reason: String(reason) });
    process.exit(1);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal bootstrap error:', err);
  process.exit(1);
});

// Trigger restart

import { prisma } from '@betterbot/db/client';
import { JobRunner } from './runner';
import { ensureScheduledJobs, registeredKinds } from './jobs/index';
import { logger } from './logger';

async function main(): Promise<void> {
  await ensureScheduledJobs();

  const runner = new JobRunner();
  await runner.start();

  logger.info('Worker listo', { kinds: registeredKinds() });

  const shutdown = async (signal: string) => {
    logger.info('Cerrando el worker', { signal });
    runner.stop();
    await prisma.$disconnect().catch(() => undefined);
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void main().catch((error) => {
  logger.error('Fallo al iniciar el worker', {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exitCode = 1;
});

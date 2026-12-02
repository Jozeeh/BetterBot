import { prisma } from '@betterbot/db/client';
import { BotManager } from './manager';
import { logger } from './logger';

async function main(): Promise<void> {
  const appKey = process.env.APP_KEY;
  if (!appKey) {
    logger.error('Falta la variable APP_KEY: no se pueden descifrar los tokens de los bots');
    process.exitCode = 1;
    return;
  }

  const manager = new BotManager(appKey);

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info('Cerrando el gestor de bots', { signal });
    await manager.stopAll();
    await prisma.$disconnect().catch(() => undefined);
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await manager.startAll();

  const status = manager.status();
  logger.info('Gestor de bots iniciado', {
    bots: status.length,
    conectados: status.filter((entry) => entry.ready).length,
  });
}

void main().catch((error) => {
  logger.error('Fallo al iniciar el gestor de bots', {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exitCode = 1;
});

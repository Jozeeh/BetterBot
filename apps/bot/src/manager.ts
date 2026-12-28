import { prisma, resetPrismaClient } from '@betterbot/db/client';
import { BotRuntime, type BotRecord } from './runtime';
import { logger } from './logger';

/**
 * Coordina todos los bots conectados. Cada bot se arranca de forma aislada: si
 * uno falla, el resto continúa funcionando.
 */
export class BotManager {
  private readonly runtimes = new Map<string, BotRuntime>();
  private readonly appKey: string;

  constructor(appKey: string) {
    this.appKey = appKey;
  }

  async startAll(): Promise<void> {
    const bots = await prisma.bot.findMany({
      where: { enabled: true },
      select: { id: true, name: true, discordAppId: true, tokenEnc: true, avatarUrl: true },
    });

    if (bots.length === 0) {
      logger.warn('No hay bots configurados para arrancar');
      return;
    }

    for (const bot of bots) {
      await this.start(bot);
    }
  }

  async start(bot: BotRecord): Promise<void> {
    if (this.runtimes.has(bot.id)) {
      return;
    }

    const runtime = new BotRuntime(bot, this.appKey);
    this.runtimes.set(bot.id, runtime);

    try {
      await runtime.start();
    } catch (error) {
      this.runtimes.delete(bot.id);
      const message = error instanceof Error ? error.message : String(error);

      logger.error('No se pudo iniciar el bot', { botId: bot.id, error: message });

      await prisma.bot
        .update({
          where: { id: bot.id },
          data: { status: 'error', statusMessage: message },
        })
        .catch(() => undefined);
    }
  }

  async stop(botId: string): Promise<void> {
    const runtime = this.runtimes.get(botId);
    if (!runtime) {
      return;
    }

    await runtime.stop();
    this.runtimes.delete(botId);

    await prisma.bot
      .update({ where: { id: botId }, data: { status: 'offline' } })
      .catch(() => undefined);
  }

  async reload(botId: string): Promise<void> {
    await this.stop(botId);
    const bot = await prisma.bot.findUnique({
      where: { id: botId },
      select: { id: true, name: true, discordAppId: true, tokenEnc: true, avatarUrl: true },
    });
    if (bot) {
      await this.start(bot);
    }
  }

  async stopAll(): Promise<void> {
    const ids = [...this.runtimes.keys()];
    await Promise.allSettled(ids.map((id) => this.stop(id)));
    await resetPrismaClient();
  }

  status(): Array<{ botId: string; ready: boolean; guilds: number }> {
    return [...this.runtimes.values()].map((runtime) => ({
      botId: runtime.id,
      ready: runtime.isReady,
      guilds: runtime.guildCount,
    }));
  }
}

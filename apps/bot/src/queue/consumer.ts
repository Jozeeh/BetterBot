import { randomUUID } from 'node:crypto';
import type { Client } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { BOT_ONLY_JOB_KINDS } from '@betterbot/core';
import { logger } from '../logger';
import { executePurge, markPurgeRun, type PurgePayload } from '../autopurge/execute';

/** Tipos de trabajo que solo el bot puede ejecutar porque necesitan Discord. */
export const BOT_JOB_KINDS = BOT_ONLY_JOB_KINDS;

export type BotJobKind = (typeof BOT_JOB_KINDS)[number];

const POLL_INTERVAL_MS = 15_000;
const LOCK_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Consume los trabajos que dependen de una conexión activa con Discord. El
 * worker no toca estos tipos, de modo que cada trabajo lo ejecuta un único
 * proceso con acceso real a la API.
 */
export class BotJobConsumer {
  readonly id = randomUUID();
  private readonly botId: string;
  private client?: Client;
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(botId: string) {
    this.botId = botId;
  }

  start(client: Client): void {
    this.client = client;
    this.running = true;
    this.timer = setInterval(() => {
      void this.tick();
    }, POLL_INTERVAL_MS);

    void this.tick();
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private async tick(): Promise<void> {
    if (!this.running || !this.client) {
      return;
    }

    try {
      await this.releaseStaleLocks();
      await this.processBatch();
    } catch (error) {
      logger.warn('Error en el consumidor de trabajos', {
        botId: this.botId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async releaseStaleLocks(): Promise<void> {
    const threshold = new Date(Date.now() - LOCK_TIMEOUT_MS);
    await prisma.job.updateMany({
      where: {
        botId: this.botId,
        kind: { in: [...BOT_JOB_KINDS] },
        lockedAt: { lt: threshold },
        completedAt: null,
      },
      data: { lockedAt: null, lockedBy: null },
    });
  }

  private async processBatch(): Promise<void> {
    const due = await prisma.job.findMany({
      where: {
        botId: this.botId,
        kind: { in: [...BOT_JOB_KINDS] },
        runAt: { lte: new Date() },
        lockedAt: null,
        completedAt: null,
      },
      orderBy: [{ priority: 'desc' }, { runAt: 'asc' }],
      take: 10,
    });

    for (const job of due) {
      const claimed = await prisma.job.updateMany({
        where: { id: job.id, lockedAt: null, completedAt: null },
        data: { lockedAt: new Date(), lockedBy: this.id },
      });

      if (claimed.count === 0) {
        continue;
      }

      await this.execute(job.id, job.kind, (job.payload ?? {}) as Record<string, unknown>);
    }
  }

  private async execute(id: string, kind: string, payload: Record<string, unknown>): Promise<void> {
    try {
      switch (kind) {
        case 'autopurge.channel': {
          const result = await executePurge(this.client!, payload as unknown as PurgePayload);
          if (payload.autopurgeId) {
            await markPurgeRun(String(payload.autopurgeId));
          }
          if (!result.ok) {
            throw new Error(result.reason ?? 'La purga no se completó');
          }
          break;
        }
        case 'roles.apply': {
          await this.applyRole(payload);
          break;
        }
        case 'moderation.unban': {
          await this.liftPunishment(payload);
          break;
        }
        case 'bot.image': {
          await this.applyImage(payload);
          break;
        }
        default:
          throw new Error(`Trabajo no soportado por el bot: ${kind}`);
      }

      await prisma.job.update({
        where: { id },
        data: { completedAt: new Date(), lockedAt: null, lockedBy: null },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.warn('Trabajo del bot fallido', {
        botId: this.botId,
        kind,
        jobId: id,
        error: message,
      });

      await prisma.job.update({
        where: { id },
        data: { completedAt: new Date(), lockedAt: null, lockedBy: null, lastError: message },
      });
    }
  }

  private async applyRole(payload: Record<string, unknown>): Promise<void> {
    const guildId = String(payload.guildId ?? '');
    const userId = String(payload.userId ?? '');
    const roleId = String(payload.roleId ?? '');
    const operation = String(payload.operation ?? 'add');

    if (!guildId || !userId || !roleId) {
      throw new Error('Datos incompletos para aplicar el rol');
    }

    const guild = await this.client!.guilds.fetch(guildId).catch(() => null);
    if (!guild) {
      throw new Error('No se pudo acceder al servidor');
    }

    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member) {
      throw new Error('El miembro ya no está en el servidor');
    }

    if (operation === 'remove') {
      await member.roles.remove(roleId, 'Rol temporal');
    } else {
      await member.roles.add(roleId, 'Rol programado');
    }
  }

  /**
   * Aplica en Discord el avatar o el banner elegido en el panel de
   * personalización. Discord limita estos cambios, así que un fallo se registra
   * en el trabajo para que el panel pueda mostrarlo.
   */
  private async applyImage(payload: Record<string, unknown>): Promise<void> {
    const kind = String(payload.kind ?? '');
    const url = String(payload.url ?? '');

    if ((kind !== 'avatar' && kind !== 'banner') || !/^https?:\/\//i.test(url)) {
      throw new Error('Datos incompletos para cambiar la imagen del bot');
    }

    const user = this.client?.user;
    if (!user) {
      throw new Error('El bot no está conectado');
    }

    if (kind === 'avatar') {
      await user.setAvatar(url);
    } else {
      await user.setBanner(url);
    }
  }

  /**
   * Levanta un castigo temporal cuya duración venció. Si el baneo ya no está
   * activo, el trabajo se considera completado sin error.
   */
  private async liftPunishment(payload: Record<string, unknown>): Promise<void> {
    const guildId = String(payload.guildId ?? '');
    const userId = String(payload.userId ?? '');
    const reason = String(payload.reason ?? 'Expiración del castigo');

    if (!guildId || !userId) {
      throw new Error('Datos incompletos para levantar el castigo');
    }

    const guild = await this.client!.guilds.fetch(guildId).catch(() => null);
    if (!guild) {
      throw new Error('No se pudo acceder al servidor');
    }

    const banned = await guild.bans.fetch(userId).catch(() => null);
    if (banned) {
      await guild.members.unban(userId, reason);
    }

    const member = await guild.members.fetch(userId).catch(() => null);
    if (member?.isCommunicationDisabled()) {
      await member.timeout(null, reason).catch(() => undefined);
    }
  }
}

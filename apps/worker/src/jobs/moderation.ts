import { prisma } from '@betterbot/db/client';
import type { JobHandler } from '../types';

export interface ExpiredCase {
  id: string;
  action: string;
  guildId: string;
  targetId: string;
  caseNumber: number;
}

/**
 * Selecciona los casos vencidos que todavía están marcados como activos. Los
 * castigos que requieren una llamada a Discord (desbaneo) se convierten en un
 * trabajo aparte; el resto solo se marca como inactivo.
 */
export function selectExpired(
  cases: Array<{
    id: string;
    action: string;
    guildId: string;
    targetId: string;
    caseNumber: number;
    active: boolean;
    expiresAt: Date | null;
  }>,
  now = new Date(),
): ExpiredCase[] {
  return cases
    .filter((entry) => entry.active && entry.expiresAt !== null && entry.expiresAt <= now)
    .map((entry) => ({
      id: entry.id,
      action: entry.action,
      guildId: entry.guildId,
      targetId: entry.targetId,
      caseNumber: entry.caseNumber,
    }));
}

const REVERTIBLE = new Set(['tempban', 'ban', 'timeout', 'mute', 'lockdown']);

/**
 * Cierra los casos temporales vencidos. Los que revierten un castigo real en
 * Discord generan un trabajo que consume el bot.
 */
export const moderationExpire: JobHandler = {
  kind: 'moderation.expire',
  async run() {
    const now = new Date();

    const pending = await prisma.modCase.findMany({
      where: { active: true, expiresAt: { not: null, lte: now } },
      take: 200,
    });

    const expired = selectExpired(pending, now);
    if (expired.length === 0) {
      return;
    }

    let queued = 0;

    for (const entry of expired) {
      const guild = await prisma.guild.findUnique({
        where: { id: entry.guildId },
        select: { discordId: true, botId: true },
      });

      if (guild && REVERTIBLE.has(entry.action)) {
        await prisma.job.create({
          data: {
            botId: guild.botId,
            kind: 'moderation.unban',
            payload: {
              guildId: guild.discordId,
              userId: entry.targetId,
              reason: `Expiración del caso #${entry.caseNumber}`,
            },
            runAt: now,
            maxAttempts: 2,
          },
        });
        queued += 1;
      }

      await prisma.modCase.update({
        where: { id: entry.id },
        data: { active: false },
      });
    }

    process.stdout.write(
      `${JSON.stringify({
        level: 'info',
        message: 'Casos temporales expirados',
        expired: expired.length,
        queued,
      })}\n`,
    );
  },
};

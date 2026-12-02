import { prisma } from '@betterbot/db/client';
import { enabledGuildIds } from '@betterbot/db/modules';
import type { JobHandler } from '../types';

const INVITE_PATTERN = /(?:discord\.(?:gg|com\/invite)|discordapp\.com\/invite)\/[a-z0-9-]+/i;
const LINK_PATTERN = /https?:\/\//i;

/**
 * Marca como pendientes las purgas cuyo intervalo ya venció. El bot consume
 * estos registros; aquí solo se calcula qué canales deben limpiarse ahora.
 */
export const autopurgeTick: JobHandler = {
  kind: 'autopurge.tick',
  async run() {
    const now = new Date();

    // El worker atiende a todos los bots: solo se programan purgas en los
    // servidores con el módulo activo.
    const guildIds = await enabledGuildIds(null, 'auto-purge');
    if (guildIds.length === 0) {
      return;
    }

    const candidates = await prisma.autopurgeChannel.findMany({
      where: { enabled: true, guildId: { in: guildIds } },
    });

    let due = 0;

    for (const entry of candidates) {
      const lastRun = entry.lastRunAt?.getTime() ?? 0;
      if (now.getTime() - lastRun < entry.intervalS * 1000) {
        continue;
      }

      await prisma.job.create({
        data: {
          botId: entry.botId,
          kind: 'autopurge.channel',
          payload: {
            autopurgeId: entry.id,
            guildId: entry.guildId,
            channelId: entry.channelId,
            messageType: entry.messageType,
            keepLast: entry.keepLast,
          },
          runAt: now,
        },
      });

      await prisma.autopurgeChannel.update({
        where: { id: entry.id },
        data: { lastRunAt: now },
      });

      due += 1;
    }

    if (due > 0) {
      process.stdout.write(
        `${JSON.stringify({ level: 'info', message: 'Purgas programadas', count: due })}\n`,
      );
    }
  },
};

export function matchesPurgeType(
  messageType: string,
  message: { content: string; authorBot: boolean; attachmentCount: number },
): boolean {
  switch (messageType) {
    case 'humans':
      return !message.authorBot;
    case 'bots':
      return message.authorBot;
    case 'links':
      return LINK_PATTERN.test(message.content);
    case 'invites':
      return INVITE_PATTERN.test(message.content);
    case 'attachments':
      return message.attachmentCount > 0;
    default:
      return true;
  }
}

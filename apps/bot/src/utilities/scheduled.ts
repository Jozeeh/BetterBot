import type { Client } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { enabledGuildIds } from '@betterbot/db/modules';
import { logger } from '../logger';
import { publishDraftEmbeds } from '../content/embed-publish';
import { publishReactionRoleMessages } from '../roles/publish';
import { republishStickies } from './sticky';

/**
 * Ejecuta las acciones programadas que requieren acceso a Discord: recordatorios
 * vencidos, sorteos finalizados, mensajes fijados y publicación de los reaction
 * roles y embeds creados desde el panel. Se invoca cada minuto.
 */
export class ScheduledEvents {
  private readonly botId: string;
  private timer?: NodeJS.Timeout;

  constructor(botId: string) {
    this.botId = botId;
  }

  start(client: Client): void {
    this.timer = setInterval(() => {
      void this.tick(client).catch(() => undefined);
    }, 60_000);

    void this.tick(client).catch(() => undefined);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private async tick(client: Client): Promise<void> {
    const steps: Array<[string, () => Promise<unknown>]> = [
      ['recordatorios', () => this.deliverReminders(client)],
      ['sorteos', () => this.finishGiveaways(client)],
      ['mensajes fijados', () => republishStickies(client, this.botId)],
      ['reaction roles', () => publishReactionRoleMessages(client, this.botId)],
      ['embeds', () => publishDraftEmbeds(client, this.botId)],
    ];

    // Cada paso es independiente: un fallo no impide ejecutar los demás.
    for (const [name, step] of steps) {
      try {
        await step();
      } catch (error) {
        logger.warn('Error en una tarea programada', {
          botId: this.botId,
          task: name,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  private async deliverReminders(client: Client): Promise<void> {
    const guildIds = await enabledGuildIds(this.botId, 'utilities');
    if (guildIds.length === 0) {
      return;
    }

    const due = await prisma.reminder.findMany({
      where: {
        botId: this.botId,
        guildId: { in: guildIds },
        completedAt: null,
        dueAt: { lte: new Date() },
      },
      take: 25,
    });

    for (const reminder of due) {
      const channel = await client.channels.fetch(reminder.channelId).catch(() => null);
      if (channel?.isTextBased() && 'send' in channel) {
        await channel
          .send(`<@${reminder.userId}> recordatorio: ${reminder.content}`)
          .catch(() => undefined);
      }
      await prisma.reminder.update({
        where: { id: reminder.id },
        data: { completedAt: new Date() },
      });
    }
  }

  private async finishGiveaways(client: Client): Promise<void> {
    const guildIds = await enabledGuildIds(this.botId, 'utilities');
    if (guildIds.length === 0) {
      return;
    }

    const due = await prisma.giveaway.findMany({
      where: {
        botId: this.botId,
        guildId: { in: guildIds },
        status: 'active',
        endsAt: { lte: new Date() },
      },
      include: { entries: true },
      take: 10,
    });

    for (const giveaway of due) {
      const candidates = giveaway.entries.map((entry) => entry.userId);
      const winners: string[] = [];

      while (winners.length < giveaway.winners && candidates.length > 0) {
        const index = Math.floor(Math.random() * candidates.length);
        const [picked] = candidates.splice(index, 1);
        if (picked) {
          winners.push(picked);
        }
      }

      const channel = await client.channels.fetch(giveaway.channelId).catch(() => null);
      if (channel?.isTextBased() && 'send' in channel) {
        await channel
          .send(
            winners.length > 0
              ? `Sorteo **${giveaway.prize}** finalizado. Ganadores: ${winners.map((id) => `<@${id}>`).join(', ')}`
              : `Sorteo **${giveaway.prize}** finalizado sin participantes.`,
          )
          .catch(() => undefined);
      }

      await prisma.giveaway.update({
        where: { id: giveaway.id },
        data: { status: 'ended' },
      });
    }
  }
}

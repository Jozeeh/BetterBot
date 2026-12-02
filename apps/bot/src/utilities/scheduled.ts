import type { Client } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { republishStickies, shouldRepublish } from './sticky';

/**
 * Ejecuta las acciones programadas que requieren acceso a Discord: recordatorios
 * vencidos, sorteos finalizados y mensajes fijados. Se invoca cada minuto.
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
    await this.deliverReminders(client);
    await this.finishGiveaways(client);
    await republishStickies(client, this.botId);
  }

  private async deliverReminders(client: Client): Promise<void> {
    const due = await prisma.reminder.findMany({
      where: { botId: this.botId, completedAt: null, dueAt: { lte: new Date() } },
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
    const due = await prisma.giveaway.findMany({
      where: { botId: this.botId, status: 'active', endsAt: { lte: new Date() } },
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

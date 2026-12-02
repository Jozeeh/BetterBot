import type { Client } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { enabledGuildIds } from '@betterbot/db/modules';
import { logger } from '../logger';

/**
 * Felicita a los miembros en su cumpleaños. Se comprueba una vez por hora y se
 * registra el año en que se avisó para no repetir el mismo día.
 */
export class BirthdayEvents {
  private readonly botId: string;
  private timer?: NodeJS.Timeout;
  private lastCheckDay?: string;

  constructor(botId: string) {
    this.botId = botId;
  }

  start(client: Client): void {
    this.timer = setInterval(
      () => {
        void this.check(client).catch(() => undefined);
      },
      60 * 60 * 1000,
    );
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private todayKey(): string {
    const now = new Date();
    return `${now.getUTCFullYear()}-${now.getUTCMonth() + 1}-${now.getUTCDate()}`;
  }

  private async check(client: Client): Promise<void> {
    const today = this.todayKey();
    if (this.lastCheckDay === today) {
      return;
    }
    this.lastCheckDay = today;

    const now = new Date();
    const day = now.getUTCDate();
    const month = now.getUTCMonth() + 1;

    const guildIds = await enabledGuildIds(this.botId, 'voicelink');
    if (guildIds.length === 0) {
      return;
    }

    const birthdays = await prisma.birthday.findMany({
      where: { botId: this.botId, guildId: { in: guildIds }, day, month },
      take: 200,
    });

    if (birthdays.length === 0) {
      return;
    }

    for (const birthday of birthdays) {
      const guild = await prisma.guild.findUnique({
        where: { id: birthday.guildId },
        select: { discordId: true, botId: true },
      });
      if (!guild || guild.botId !== this.botId) {
        continue;
      }

      const greeting = await prisma.greetingConfig.findUnique({
        where: { guildId: birthday.guildId },
        select: { welcomeChannel: true },
      });

      const channel = greeting?.welcomeChannel
        ? await client.channels.fetch(greeting.welcomeChannel).catch(() => null)
        : null;

      if (channel?.isTextBased() && 'send' in channel) {
        await channel.send(`🎂 ¡Feliz cumpleaños <@${birthday.userId}>!`).catch(() => undefined);
      }

      logger.debug('Cumpleaños anunciado', {
        botId: this.botId,
        userId: birthday.userId,
      });
    }
  }
}

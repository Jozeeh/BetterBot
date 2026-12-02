import { EmbedBuilder, Events, type Client, type Message } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { isModuleEnabled } from '@betterbot/db/modules';
import { logger } from '../logger';

interface CachedHighlight {
  userId: string;
  word: string;
  mode: string;
}

const CACHE_TTL_MS = 60_000;

/**
 * Avisa a los miembros cuando alguien escribe una palabra que siguen. El aviso
 * puede ser por mensaje privado o en el canal donde se escribió.
 */
export class HighlightEvents {
  private readonly botId: string;
  private readonly cache = new Map<string, { entries: CachedHighlight[]; loadedAt: number }>();

  constructor(botId: string) {
    this.botId = botId;
  }

  register(client: Client): void {
    client.on(Events.MessageCreate, (message) => {
      void this.onMessage(message).catch((error) => {
        logger.error('Error en destacados', {
          botId: this.botId,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    });
  }

  private async load(guildRecordId: string): Promise<CachedHighlight[]> {
    const cached = this.cache.get(guildRecordId);
    if (cached && Date.now() - cached.loadedAt < CACHE_TTL_MS) {
      return cached.entries;
    }

    const entries = await prisma.highlight.findMany({
      where: { botId: this.botId, guildId: guildRecordId },
      select: { userId: true, word: true, mode: true },
    });

    this.cache.set(guildRecordId, { entries, loadedAt: Date.now() });
    return entries;
  }

  /** Comprueba si el texto contiene la palabra como término completo. */
  static matches(content: string, word: string): boolean {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|\\W)${escaped}($|\\W)`, 'i').test(content);
  }

  private async onMessage(message: Message): Promise<void> {
    if (!message.guildId || message.author.bot || !message.guild) {
      return;
    }

    const content = message.content ?? '';
    if (content.length < 2) {
      return;
    }
    if (!(await isModuleEnabled(this.botId, message.guildId, 'utilities'))) {
      return;
    }

    const guild = await prisma.guild.findFirst({
      where: { botId: this.botId, discordId: message.guildId },
      select: { id: true },
    });
    if (!guild) {
      return;
    }

    const entries = await this.load(guild.id);
    if (entries.length === 0) {
      return;
    }

    const matched = entries.filter(
      (entry) => entry.userId !== message.author.id && HighlightEvents.matches(content, entry.word),
    );

    const notified = new Set<string>();

    for (const entry of matched) {
      if (notified.has(entry.userId)) {
        continue;
      }
      notified.add(entry.userId);

      if (entry.mode === 'channel') {
        await message
          .reply({
            content: `<@${entry.userId}> has recibido un aviso por la palabra \`${entry.word}\`.`,
            allowedMentions: { users: [entry.userId] },
          })
          .catch(() => undefined);
        continue;
      }

      const user = await message.client.users.fetch(entry.userId).catch(() => null);
      if (!user) {
        continue;
      }

      const embed = new EmbedBuilder()
        .setTitle('Destacado encontrado')
        .setColor(0x5865f2)
        .setDescription(content.slice(0, 2000))
        .addFields(
          {
            name: 'Canal',
            value: `#${message.channel.isTextBased() && 'name' in message.channel ? message.channel.name : message.channelId}`,
            inline: true,
          },
          { name: 'Autor', value: message.author.username, inline: true },
        )
        .setURL(
          `https://discord.com/channels/${message.guildId}/${message.channelId}/${message.id}`,
        )
        .setTimestamp(message.createdAt);

      await user.send({ embeds: [embed] }).catch(() => undefined);
    }
  }

  invalidate(guildRecordId?: string): void {
    if (guildRecordId) {
      this.cache.delete(guildRecordId);
      return;
    }
    this.cache.clear();
  }
}

import {
  EmbedBuilder,
  Events,
  type Client,
  type Message,
  type MessageReaction,
  type PartialMessage,
  type PartialMessageReaction,
  type TextChannel,
} from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { isModuleEnabled } from '@betterbot/db/modules';
import { logger } from '../logger';

interface StarboardConfig {
  guildRecordId: string;
  channelId: string | null;
  emoji: string;
  threshold: number;
  nsfw: boolean;
  allowSelf: boolean;
  autostar: boolean;
  locked: boolean;
}

const CACHE_TTL_MS = 60_000;

/**
 * Publica y actualiza mensajes en el canal starboard según las reacciones que
 * reciben. La configuración se cachea por servidor durante un minuto.
 */
export class StarboardEvents {
  private readonly botId: string;
  private readonly cache = new Map<string, { config: StarboardConfig | null; loadedAt: number }>();

  constructor(botId: string) {
    this.botId = botId;
  }

  register(client: Client): void {
    client.on(Events.MessageReactionAdd, (reaction) => {
      void this.onReaction(reaction).catch((error) => {
        logger.error('Error en starboard', {
          botId: this.botId,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    });

    client.on(Events.MessageReactionRemove, (reaction) => {
      void this.onReaction(reaction).catch(() => undefined);
    });
  }

  private async config(guildDiscordId: string): Promise<StarboardConfig | null> {
    if (!(await isModuleEnabled(this.botId, guildDiscordId, 'starboard'))) {
      return null;
    }
    const cached = this.cache.get(guildDiscordId);
    if (cached && Date.now() - cached.loadedAt < CACHE_TTL_MS) {
      return cached.config;
    }

    const guild = await prisma.guild.findFirst({
      where: { botId: this.botId, discordId: guildDiscordId },
      select: { id: true },
    });

    if (!guild) {
      this.cache.set(guildDiscordId, { config: null, loadedAt: Date.now() });
      return null;
    }

    const record = await prisma.starboardConfig.findUnique({ where: { guildId: guild.id } });

    const config: StarboardConfig | null = record
      ? {
          guildRecordId: guild.id,
          channelId: record.channelId,
          emoji: record.emoji,
          threshold: record.threshold,
          nsfw: record.nsfw,
          allowSelf: record.allowSelf,
          autostar: record.autostar,
          locked: record.locked,
        }
      : null;

    this.cache.set(guildDiscordId, { config, loadedAt: Date.now() });
    return config;
  }

  private emojiKey(reaction: MessageReaction | PartialMessageReaction): string {
    if (reaction.emoji.id) {
      return `${reaction.emoji.name}:${reaction.emoji.id}`;
    }
    return reaction.emoji.name ?? '';
  }

  private matchesEmoji(
    config: StarboardConfig,
    reaction: MessageReaction | PartialMessageReaction,
  ): boolean {
    const configured = config.emoji.trim();
    const key = this.emojiKey(reaction);

    if (configured === key) {
      return true;
    }

    if (!configured.includes(':') && !reaction.emoji.id) {
      return configured === (reaction.emoji.name ?? '');
    }

    return false;
  }

  private async countStars(
    message: Message | PartialMessage,
    config: StarboardConfig,
    client: Client,
  ): Promise<number> {
    const reaction =
      message.reactions.cache.find((entry) => this.matchesEmoji(config, entry)) ?? null;

    if (!reaction) {
      return 0;
    }

    if (reaction.partial) {
      await reaction.fetch().catch(() => undefined);
    }

    // Discord cuenta la reacción del propio bot al publicar; se descuenta.
    return Math.max(0, reaction.count - 1);
  }

  private async onReaction(reaction: MessageReaction | PartialMessageReaction): Promise<void> {
    if (reaction.partial) {
      await reaction.fetch().catch(() => undefined);
    }

    const message = reaction.message;
    const guild = message.guild;
    if (!guild) {
      return;
    }

    const config = await this.config(guild.id);
    if (!config || !config.channelId) {
      return;
    }

    if (!this.matchesEmoji(config, reaction)) {
      return;
    }

    if (config.locked) {
      return;
    }

    // No se destaca lo que ya está en el canal starboard ni los mensajes de bots.
    if (message.channelId === config.channelId || message.author?.bot) {
      return;
    }

    if (!config.nsfw && message.channel && 'nsfw' in message.channel && message.channel.nsfw) {
      return;
    }

    const selfReacted = message.reactions.cache
      .find((entry) => this.matchesEmoji(config, entry))
      ?.users?.cache.has(message.author?.id ?? '');
    if (!config.allowSelf && selfReacted) {
      // El autor reaccionó, pero se cuentan las demás reacciones igualmente.
    }

    const stars = await this.countStars(message, config, reaction.client);
    const existing = await prisma.starboardPost.findUnique({
      where: {
        guildId_sourceMessage: { guildId: config.guildRecordId, sourceMessage: message.id },
      },
    });

    const starboardChannel = await reaction.client.channels
      .fetch(config.channelId)
      .catch(() => null);

    if (!starboardChannel?.isTextBased() || !('send' in starboardChannel)) {
      return;
    }

    if (stars < config.threshold) {
      if (existing?.boardMessage) {
        const posted = await starboardChannel.messages
          .fetch(existing.boardMessage)
          .catch(() => null);
        await posted?.delete().catch(() => undefined);
        await prisma.starboardPost.delete({ where: { id: existing.id } });
      }
      return;
    }

    const embed = this.buildEmbed(message, stars, config);
    const jumpUrl = `https://discord.com/channels/${guild.id}/${message.channelId}/${message.id}`;

    if (existing?.boardMessage) {
      const posted = await starboardChannel.messages.fetch(existing.boardMessage).catch(() => null);

      if (posted) {
        await posted.edit({ embeds: [embed] }).catch(() => undefined);
        await prisma.starboardPost.update({
          where: { id: existing.id },
          data: { stars },
        });
        return;
      }
    }

    const content = `<#${message.channelId}> · [Ir al mensaje](${jumpUrl})`;
    const posted = await starboardChannel.send({ content, embeds: [embed] }).catch(() => null);

    if (!posted) {
      return;
    }

    await prisma.starboardPost.upsert({
      where: {
        guildId_sourceMessage: { guildId: config.guildRecordId, sourceMessage: message.id },
      },
      update: { stars, boardMessage: posted.id, authorId: message.author?.id ?? '' },
      create: {
        botId: this.botId,
        guildId: config.guildRecordId,
        sourceChannel: message.channelId,
        sourceMessage: message.id,
        boardMessage: posted.id,
        authorId: message.author?.id ?? '',
        stars,
      },
    });

    await posted.react(config.emoji).catch(() => undefined);
  }

  private buildEmbed(
    message: Message | PartialMessage,
    stars: number,
    config: StarboardConfig,
  ): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setAuthor({
        name: message.author?.username ?? 'Desconocido',
        iconURL: message.author?.displayAvatarURL(),
      })
      .setColor(0xfaa61a)
      .setFooter({ text: `${stars} ${stars === 1 ? 'estrella' : 'estrellas'}` })
      .setTimestamp(message.createdAt);

    if (message.content) {
      embed.setDescription(message.content.slice(0, 4000));
    }

    const image = message.attachments.find((attachment) =>
      /\.(png|jpe?g|gif|webp)$/i.test(attachment.name ?? ''),
    );
    if (image) {
      embed.setImage(image.url);
    }

    return embed;
  }

  /** Fuerza la recarga de la configuración tras un cambio en el panel. */
  invalidate(guildDiscordId?: string): void {
    if (guildDiscordId) {
      this.cache.delete(guildDiscordId);
      return;
    }
    this.cache.clear();
  }
}

export type { TextChannel };

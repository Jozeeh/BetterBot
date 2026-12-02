import type { Client, GuildMember, Role } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { logger } from '../logger';

/**
 * Publica anuncios en un feed mencionando temporalmente un rol. El rol se marca
 * como mencionable solo durante el envío y se revierte inmediatamente, lo que
 * evita que quede expuesto a menciones no deseadas.
 */
export class FeedService {
  private readonly botId: string;

  constructor(botId: string) {
    this.botId = botId;
  }

  async announce(
    client: Client,
    guildDiscordId: string,
    feedName: string,
    content: string,
  ): Promise<{ ok: boolean; message?: string }> {
    const guild = await prisma.guild.findFirst({
      where: { botId: this.botId, discordId: guildDiscordId },
      select: { id: true },
    });

    if (!guild) {
      return { ok: false, message: 'El servidor no está registrado' };
    }

    const feed = await prisma.feed.findFirst({
      where: { botId: this.botId, guildId: guild.id, name: feedName.toLowerCase() },
    });

    if (!feed) {
      return { ok: false, message: 'El feed no existe' };
    }

    const discordGuild = await client.guilds.fetch(guildDiscordId).catch(() => null);
    if (!discordGuild) {
      return { ok: false, message: 'No se pudo acceder al servidor' };
    }

    const channel = await discordGuild.channels.fetch(feed.channelId).catch(() => null);
    if (!channel?.isTextBased() || !('send' in channel)) {
      return { ok: false, message: 'El canal del feed no es válido' };
    }

    const role = await discordGuild.roles.fetch(feed.roleId).catch(() => null);
    const wasMentionable = role?.mentionable ?? false;

    if (role && !wasMentionable) {
      await (role as Role).setMentionable(true, 'Anuncio de feed').catch(() => undefined);
    }

    try {
      await channel.send({
        content,
        allowedMentions: role ? { roles: [role.id] } : { parse: [] },
      });
    } finally {
      if (role && !wasMentionable) {
        await (role as Role).setMentionable(false, 'Fin del anuncio').catch(() => undefined);
      }
    }

    return { ok: true };
  }

  /**
   * Ventana de mención usada por la publicación automática de fuentes: activa
   * el rol, envía y revierte en la misma operación.
   */
  async publishWithRole(
    client: Client,
    guildDiscordId: string,
    channelId: string,
    roleId: string | null,
    content: string,
  ): Promise<boolean> {
    const discordGuild = await client.guilds.fetch(guildDiscordId).catch(() => null);
    if (!discordGuild) {
      return false;
    }

    const channel = await discordGuild.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased() || !('send' in channel)) {
      return false;
    }

    const role = roleId ? await discordGuild.roles.fetch(roleId).catch(() => null) : null;
    const wasMentionable = role?.mentionable ?? false;

    if (role && !wasMentionable) {
      await (role as Role).setMentionable(true, 'Publicación automática').catch(() => undefined);
    }

    try {
      await channel.send({
        content,
        allowedMentions: role ? { roles: [role.id] } : { parse: [] },
      });
    } catch (error) {
      logger.warn('No se pudo publicar en el feed', {
        botId: this.botId,
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    } finally {
      if (role && !wasMentionable) {
        await (role as Role).setMentionable(false, 'Fin de la publicación').catch(() => undefined);
      }
    }

    return true;
  }

  /** Roles que pueden mencionarse en un canal dado. */
  async roleForChannel(
    guildDiscordId: string,
    channelId: string,
  ): Promise<{ roleId: string; name: string } | null> {
    const guild = await prisma.guild.findFirst({
      where: { botId: this.botId, discordId: guildDiscordId },
      select: { id: true },
    });
    if (!guild) {
      return null;
    }

    const feed = await prisma.feed.findFirst({
      where: { botId: this.botId, guildId: guild.id, channelId },
    });

    return feed ? { roleId: feed.roleId, name: feed.name } : null;
  }
}

export type { GuildMember };

import {
  Events,
  type Client,
  type Guild,
  type GuildBan,
  type GuildMember,
  type PartialGuildMember,
  type User,
} from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { isModuleEnabled } from '@betterbot/db/modules';
import { createContext, runTag } from '@betterbot/tagscript';
import { logger } from '../logger';

interface GreetingTarget {
  user: Pick<User, 'id' | 'username'>;
  guild: Pick<Guild, 'id' | 'name' | 'memberCount'>;
  channelId?: string;
}

/**
 * Sustituye las variables de TagScript de un mensaje de bienvenida, despedida
 * o baneo. Devuelve `null` cuando el resultado queda vacío.
 */
export function renderGreeting(template: string, target: GreetingTarget): string | null {
  const result = runTag(
    template,
    createContext({
      userId: target.user.id,
      userName: target.user.username,
      serverId: target.guild.id,
      serverName: target.guild.name,
      memberCount: target.guild.memberCount,
      channelId: target.channelId ?? '',
    }),
  );
  const output = result.output.trim().slice(0, 2000);
  return output.length > 0 ? output : null;
}

/**
 * Publica los mensajes de entrada, salida y baneo configurados en el panel, y
 * envía el mensaje privado de bienvenida cuando está activado.
 */
export class GreetingEvents {
  private readonly botId: string;

  constructor(botId: string) {
    this.botId = botId;
  }

  register(client: Client): void {
    client.on(Events.GuildMemberAdd, (member) => {
      void this.onJoin(member).catch((error) => this.fail('entrada', error));
    });
    client.on(Events.GuildMemberRemove, (member) => {
      void this.onLeave(member).catch((error) => this.fail('salida', error));
    });
    client.on(Events.GuildBanAdd, (ban) => {
      void this.onBan(ban).catch((error) => this.fail('baneo', error));
    });
  }

  private fail(kind: string, error: unknown): void {
    logger.error('Error al enviar el mensaje de bienvenida', {
      botId: this.botId,
      kind,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  private async loadConfig(guildDiscordId: string) {
    if (!(await isModuleEnabled(this.botId, guildDiscordId, 'welcome'))) {
      return null;
    }
    const guild = await prisma.guild.findFirst({
      where: { botId: this.botId, discordId: guildDiscordId },
      select: { id: true },
    });
    if (!guild) {
      return null;
    }
    return prisma.greetingConfig.findFirst({
      where: { botId: this.botId, guildId: guild.id },
    });
  }

  private async send(
    guild: Guild,
    channelId: string | null,
    template: string | null,
    user: User,
  ): Promise<void> {
    if (!channelId || !template) {
      return;
    }
    const content = renderGreeting(template, { user, guild, channelId });
    if (!content) {
      return;
    }
    const channel = await guild.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased() || !('send' in channel)) {
      return;
    }
    await channel.send({ content, allowedMentions: { users: [user.id] } });
  }

  private async onJoin(member: GuildMember): Promise<void> {
    if (member.user.bot) {
      return;
    }
    const config = await this.loadConfig(member.guild.id);
    if (!config) {
      return;
    }

    await this.send(member.guild, config.welcomeChannel, config.welcomeMessage, member.user);

    if (config.dmEnabled && config.joinDm) {
      const content = renderGreeting(config.joinDm, { user: member.user, guild: member.guild });
      if (content) {
        await member.send({ content }).catch(() => undefined);
      }
    }
  }

  private async onLeave(member: GuildMember | PartialGuildMember): Promise<void> {
    if (member.user?.bot) {
      return;
    }
    const config = await this.loadConfig(member.guild.id);
    if (!config?.farewellChannel || !config.farewellMessage) {
      return;
    }

    // Un baneo también provoca la salida del miembro: en ese caso se publica
    // solo el mensaje de baneo.
    if (config.banMessage) {
      const ban = await member.guild.bans.fetch(member.id).catch(() => null);
      if (ban) {
        return;
      }
    }

    const user = member.user ?? (await member.client.users.fetch(member.id).catch(() => null));
    if (!user) {
      return;
    }
    await this.send(member.guild, config.farewellChannel, config.farewellMessage, user);
  }

  private async onBan(ban: GuildBan): Promise<void> {
    const config = await this.loadConfig(ban.guild.id);
    if (!config) {
      return;
    }
    await this.send(ban.guild, config.farewellChannel, config.banMessage, ban.user);
  }
}

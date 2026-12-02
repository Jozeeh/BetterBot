import {
  EmbedBuilder,
  Events,
  type Client,
  type GuildMember,
  type Message,
  type PartialMessage,
  type PartialGuildMember,
  type VoiceState,
} from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { isModuleEnabled } from '@betterbot/db/modules';

/** Mapa de eventos a bits, con el mismo orden que usa la documentación. */
export const LOG_EVENTS: Record<string, number> = {
  delete: 1,
  edit: 2,
  purge: 4,
  role: 8,
  avatar: 32,
  ban: 64,
  unban: 128,
  join: 256,
  leave: 512,
  channelcreate: 1024,
  channelupdate: 2048,
  channeldelete: 4096,
  voicejoin: 8192,
  voicemove: 16384,
  voiceleave: 32768,
  rolecreate: 65536,
  roleupdate: 131072,
  roledelete: 262144,
  server: 524288,
  emoji: 1048576,
  discord: 2097152,
};

export const LOG_EVENT_LABELS: Record<string, string> = {
  delete: 'Mensajes eliminados',
  edit: 'Mensajes editados',
  purge: 'Borrado masivo',
  role: 'Cambios de roles de miembros',
  avatar: 'Cambios de avatar',
  ban: 'Baneos',
  unban: 'Desbaneos',
  join: 'Entradas al servidor',
  leave: 'Salidas del servidor',
  channelcreate: 'Canales creados',
  channelupdate: 'Canales actualizados',
  channeldelete: 'Canales eliminados',
  voicejoin: 'Entradas a voz',
  voicemove: 'Cambios de canal de voz',
  voiceleave: 'Salidas de voz',
  rolecreate: 'Roles creados',
  roleupdate: 'Roles actualizados',
  roledelete: 'Roles eliminados',
  server: 'Cambios del servidor',
  emoji: 'Cambios de emojis',
  discord: 'Invitaciones publicadas',
};

interface LogTarget {
  botId: string;
  guildRecordId: string;
  channelId: string | null;
}

/**
 * Emite los eventos de registro. Cada evento se compara contra la máscara de
 * bits configurada para el servidor y se publica en su canal correspondiente.
 */
export class LogEvents {
  private readonly botId: string;

  constructor(botId: string) {
    this.botId = botId;
  }

  register(client: Client): void {
    client.on(Events.MessageDelete, (message) => {
      void this.onMessageDelete(message).catch(() => undefined);
    });

    client.on(Events.MessageUpdate, (_old, updated) => {
      void this.onMessageEdit(updated).catch(() => undefined);
    });

    client.on(Events.GuildMemberAdd, (member) => {
      void this.onMemberEvent(member, 'join', 'Miembro entró').catch(() => undefined);
    });

    client.on(Events.GuildMemberRemove, (member) => {
      void this.onMemberEvent(member, 'leave', 'Miembro salió').catch(() => undefined);
    });
    client.on(Events.VoiceStateUpdate, (oldState, newState) => {
      void this.onVoice(oldState, newState).catch(() => undefined);
    });
  }

  private async target(discordGuildId: string, event: string): Promise<LogTarget | null> {
    if (!(await isModuleEnabled(this.botId, discordGuildId, 'logging'))) {
      return null;
    }
    const guild = await prisma.guild.findFirst({
      where: { botId: this.botId, discordId: discordGuildId },
      select: { id: true },
    });

    if (!guild) {
      return null;
    }

    const config = await prisma.logConfig.findUnique({ where: { guildId: guild.id } });
    if (!config) {
      return null;
    }

    const bit = LOG_EVENTS[event] ?? 0;
    if (bit > 0 && (config.eventMask & bit) === 0) {
      return null;
    }

    const channelFor = (): string | null => {
      switch (event) {
        case 'join':
        case 'leave':
          return config.joinChannelId ?? config.channelId;
        case 'voicejoin':
        case 'voicemove':
        case 'voiceleave':
          return config.voiceChannelId ?? config.channelId;
        case 'role':
        case 'avatar':
        case 'ban':
        case 'unban':
        case 'name':
          return config.memberChannelId ?? config.channelId;
        case 'channelcreate':
        case 'channelupdate':
        case 'channeldelete':
        case 'server':
        case 'emoji':
        case 'rolecreate':
        case 'roleupdate':
        case 'roledelete':
          return config.serverChannelId ?? config.channelId;
        default:
          return config.messageChannelId ?? config.channelId;
      }
    };

    return { botId: this.botId, guildRecordId: guild.id, channelId: channelFor() };
  }

  private async publish(client: Client, target: LogTarget, embed: EmbedBuilder): Promise<void> {
    if (!target.channelId) {
      return;
    }
    const channel = await client.channels.fetch(target.channelId).catch(() => null);
    if (channel?.isTextBased() && 'send' in channel) {
      await channel.send({ embeds: [embed] }).catch(() => undefined);
    }
  }

  private async onMessageDelete(message: Message | PartialMessage): Promise<void> {
    if (!message.guildId || message.author?.bot) {
      return;
    }

    const target = await this.target(message.guildId, 'delete');
    if (!target) {
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle('Mensaje eliminado')
      .setColor(0xed4245)
      .addFields(
        {
          name: 'Autor',
          value: message.author ? `${message.author.tag}` : 'Desconocido',
          inline: true,
        },
        { name: 'Canal', value: `<#${message.channelId}>`, inline: true },
        {
          name: 'Contenido',
          value: (message.content || '(sin texto)').slice(0, 1024),
        },
      )
      .setTimestamp();

    await this.publish(message.client, target, embed);
  }

  private async onMessageEdit(updated: Message | PartialMessage): Promise<void> {
    if (!updated.guildId || updated.author?.bot) {
      return;
    }

    const target = await this.target(updated.guildId, 'edit');
    if (!target) {
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle('Mensaje editado')
      .setColor(0xfaa61a)
      .addFields(
        {
          name: 'Autor',
          value: updated.author ? `${updated.author.tag}` : 'Desconocido',
          inline: true,
        },
        { name: 'Canal', value: `<#${updated.channelId}>`, inline: true },
        { name: 'Contenido', value: (updated.content || '(sin texto)').slice(0, 1024) },
      )
      .setTimestamp();

    await this.publish(updated.client, target, embed);
  }

  private async onMemberEvent(
    member: GuildMember | PartialGuildMember,
    event: 'join' | 'leave',
    title: string,
  ): Promise<void> {
    const target = await this.target(member.guild.id, event);
    if (!target) {
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle(title)
      .setColor(event === 'join' ? 0x3ba55d : 0xed4245)
      .setDescription(`${member.user.tag} (${member.id})`)
      .setThumbnail(member.user.displayAvatarURL())
      .setTimestamp();

    await this.publish(member.client, target, embed);
  }

  private async onVoice(oldState: VoiceState, newState: VoiceState): Promise<void> {
    const guildId = newState.guild?.id ?? oldState.guild?.id;
    if (!guildId) {
      return;
    }

    let event: string | null = null;
    if (!oldState.channelId && newState.channelId) {
      event = 'voicejoin';
    } else if (oldState.channelId && !newState.channelId) {
      event = 'voiceleave';
    } else if (
      oldState.channelId &&
      newState.channelId &&
      oldState.channelId !== newState.channelId
    ) {
      event = 'voicemove';
    }

    if (!event) {
      return;
    }

    const target = await this.target(guildId, event);
    if (!target) {
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle(
        event === 'voicejoin'
          ? 'Entrada a voz'
          : event === 'voiceleave'
            ? 'Salida de voz'
            : 'Cambio de voz',
      )
      .setColor(0x5865f2)
      .addFields(
        {
          name: 'Miembro',
          value: newState.member?.user.tag ?? oldState.member?.user.tag ?? 'Desconocido',
        },
        {
          name: 'Canal',
          value: `<#${newState.channelId ?? oldState.channelId}>`,
        },
      )
      .setTimestamp();

    await this.publish(newState.client, target, embed);
  }
}

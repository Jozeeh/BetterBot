import {
  Events,
  type Client,
  type GuildMember,
  type MessageReaction,
  type PartialMessageReaction,
  type PartialUser,
  type User,
} from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { isModuleEnabled } from '@betterbot/db/modules';
import { logger } from '../logger';
import { rolesForJoin, scheduleTimedRoles, captureStickyRoles, addRoles } from './service';
import { handleReaction } from './reaction';

/**
 * Conecta los eventos de Discord relacionados con roles: entrada de miembros,
 * salida (para conservar roles pegados) y reacciones en mensajes de roles.
 */
export class RoleEvents {
  private readonly botId: string;

  constructor(botId: string) {
    this.botId = botId;
  }

  register(client: Client): void {
    client.on(Events.GuildMemberAdd, (member) => {
      void this.onMemberAdd(member).catch((error) => {
        logger.error('Error al asignar roles de entrada', {
          botId: this.botId,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    });

    client.on(Events.GuildMemberRemove, (member) => {
      void this.onMemberRemove(member).catch(() => undefined);
    });

    client.on(Events.MessageReactionAdd, (reaction, user) => {
      void this.onReaction(reaction, user, true).catch(() => undefined);
    });

    client.on(Events.MessageReactionRemove, (reaction, user) => {
      void this.onReaction(reaction, user, false).catch(() => undefined);
    });
  }

  private async guildRecord(discordId: string): Promise<string | null> {
    const guild = await prisma.guild.findFirst({
      where: { botId: this.botId, discordId },
      select: { id: true },
    });
    return guild?.id ?? null;
  }

  private async onMemberAdd(member: GuildMember): Promise<void> {
    if (!(await isModuleEnabled(this.botId, member.guild.id, 'roles'))) {
      return;
    }

    const guildRecordId = await this.guildRecord(member.guild.id);
    if (!guildRecordId) {
      return;
    }

    const roleIds = await rolesForJoin(this.botId, guildRecordId);
    if (roleIds.length > 0) {
      const result = await addRoles(member, roleIds);
      if (result.failed.length > 0) {
        logger.warn('Roles de entrada no aplicados', {
          botId: this.botId,
          guildId: member.guild.id,
          failed: result.failed.length,
        });
      }
    }

    await scheduleTimedRoles(this.botId, guildRecordId, member.guild.id, member.id);
  }

  private async onMemberRemove(member: GuildMember | PartialGuildMemberLike): Promise<void> {
    if (!member.guild) {
      return;
    }
    if (!(await isModuleEnabled(this.botId, member.guild.id, 'roles'))) {
      return;
    }

    const guildRecordId = await this.guildRecord(member.guild.id);
    if (!guildRecordId) {
      return;
    }

    const botRoleIds = await prisma.autorole.findMany({
      where: { botId: this.botId, guildId: guildRecordId },
      select: { roleId: true },
    });

    const assigned = botRoleIds.map((entry) => entry.roleId);
    const memberRoles = [...(member.roles?.cache.values() ?? [])]
      .map((role) => role.id)
      .filter((roleId) => roleId !== member.guild?.id && !assigned.includes(roleId));

    if (memberRoles.length > 0) {
      await captureStickyRoles(this.botId, guildRecordId, memberRoles);
    }
  }

  private async onReaction(
    reaction: MessageReaction | PartialMessageReaction,
    user: User | PartialUser,
    adding: boolean,
  ): Promise<void> {
    if (user.bot) {
      return;
    }

    if (reaction.partial) {
      await reaction.fetch().catch(() => undefined);
    }

    const guild = reaction.message.guild;
    if (!guild) {
      return;
    }
    if (!(await isModuleEnabled(this.botId, guild.id, 'reactionroles'))) {
      return;
    }

    const guildRecordId = await this.guildRecord(discordId(guild.id));
    if (!guildRecordId) {
      return;
    }

    const messageId = reaction.message.id;
    const emoji = reaction.emoji.id
      ? `${reaction.emoji.name}:${reaction.emoji.id}`
      : (reaction.emoji.name ?? '');

    const member = await guild.members.fetch(user.id).catch(() => null);
    if (!member) {
      return;
    }

    if (!adding) {
      // En modo normal, quitar la reacción retira el rol.
      const message = await prisma.reactionRoleMessage.findFirst({
        where: { botId: this.botId, guildId: guildRecordId, messageId },
        include: { pairs: true },
      });
      if (message && message.type === 'normal') {
        const pair = message.pairs.find((entry) => entry.emoji === emoji);
        if (pair) {
          await member.roles.remove(pair.roleId, 'BetterBot').catch(() => undefined);
        }
      }
      return;
    }

    const outcome = await handleReaction(
      { botId: this.botId, guildRecordId, member },
      messageId,
      emoji,
    );

    if (outcome.reason && !outcome.changed) {
      logger.debug('Reaction role sin efecto', {
        botId: this.botId,
        messageId,
        reason: outcome.reason,
      });
    }
  }
}

interface PartialGuildMemberLike {
  guild?: { id: string } | null;
  roles?: { cache: Map<string, { id: string }> };
}

function discordId(value: string): string {
  return value;
}

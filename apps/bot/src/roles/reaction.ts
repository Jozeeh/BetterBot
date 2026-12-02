import type { GuildMember } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import type { Prisma } from '@betterbot/db';
import { planRoleChange } from '@betterbot/discord';
import { addRoles, removeRoles } from './service';

export interface ReactionContext {
  botId: string;
  guildRecordId: string;
  member: GuildMember;
}

export interface ReactionOutcome {
  changed: boolean;
  added: string[];
  removed: string[];
  reason?: string;
}

async function resolveMessage(botId: string, guildRecordId: string, messageId: string) {
  return prisma.reactionRoleMessage.findFirst({
    where: { botId, guildId: guildRecordId, messageId },
    include: { pairs: { orderBy: { position: 'asc' } } },
  });
}

/**
 * Aplica un cambio de rol a partir de la reacción o interacción sobre un
 * mensaje de reaction roles. El plan de cambio se calcula en el paquete
 * compartido y aquí solo se ejecuta contra Discord.
 */
export async function handleReaction(
  context: ReactionContext,
  messageId: string,
  emoji: string,
): Promise<ReactionOutcome> {
  const message = await resolveMessage(context.botId, context.guildRecordId, messageId);

  if (!message) {
    return { changed: false, added: [], removed: [], reason: 'Mensaje no configurado' };
  }

  const pair = message.pairs.find((entry) => entry.emoji === emoji);
  if (!pair) {
    return { changed: false, added: [], removed: [], reason: 'Emoji sin rol asociado' };
  }

  const configured = message.pairs.map((entry) => entry.roleId);
  const currentRoleIds = context.member.roles.cache
    .filter((role) => configured.includes(role.id))
    .map((role) => role.id);

  const plan = planRoleChange({
    type: message.type,
    currentRoleIds,
    targetRoleId: pair.roleId,
    selectedRoleIds: [],
    roleLimit: message.limitCount,
  });

  if (plan.ignored) {
    return {
      changed: false,
      added: [],
      removed: [],
      reason: plan.reason,
    };
  }

  const addResult =
    plan.add.length > 0 ? await addRoles(context.member, plan.add) : { added: [], failed: [] };
  const removeResult =
    plan.remove.length > 0
      ? await removeRoles(context.member, plan.remove)
      : { removed: [], failed: [] };

  const changed = addResult.added.length > 0 || removeResult.removed.length > 0;

  return {
    changed,
    added: addResult.added,
    removed: removeResult.removed,
    reason: changed ? undefined : 'No se pudo aplicar el cambio de rol',
  };
}

export type ReactionRoleMessageWithPairs = Prisma.ReactionRoleMessageGetPayload<{
  include: { pairs: true };
}>;

export async function listReactionRoleMessages(
  botId: string,
  guildRecordId: string,
): Promise<ReactionRoleMessageWithPairs[]> {
  return prisma.reactionRoleMessage.findMany({
    where: { botId, guildId: guildRecordId },
    include: { pairs: { orderBy: { position: 'asc' } } },
    orderBy: { createdAt: 'desc' },
  });
}

export async function deleteReactionRoleMessage(
  botId: string,
  guildRecordId: string,
  id: string,
): Promise<boolean> {
  const result = await prisma.reactionRoleMessage.deleteMany({
    where: { id, botId, guildId: guildRecordId },
  });
  return result.count > 0;
}

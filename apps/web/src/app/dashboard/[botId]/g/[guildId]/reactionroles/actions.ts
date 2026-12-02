'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { isReactionRoleType } from '@betterbot/discord';
import { intInRange } from '@/lib/forms';

const ID_PATTERN = /^\d{5,25}$/;
const MAX_REACTIONS = 20;

export interface ReactionPairInput {
  emoji: string;
  roleId: string;
  label?: string;
  style?: string;
}

export async function createReactionMessage(
  botId: string,
  guildDiscordId: string,
  input: {
    channelId: string;
    title?: string;
    description?: string;
    type: string;
    limitCount?: number | null;
    pairs: ReactionPairInput[];
  },
): Promise<{ ok: boolean; error?: string; pages?: number; id?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  if (!ID_PATTERN.test(input.channelId)) {
    return { ok: false, error: 'El identificador del canal no es válido' };
  }

  if (!isReactionRoleType(input.type)) {
    return { ok: false, error: 'El tipo de mensaje no es válido' };
  }

  const limitCount =
    input.limitCount === null || input.limitCount === undefined
      ? null
      : intInRange(input.limitCount, 1, MAX_REACTIONS);
  if (input.limitCount != null && limitCount === null) {
    return { ok: false, error: `El límite de roles debe estar entre 1 y ${MAX_REACTIONS}` };
  }

  const pairs = input.pairs.filter(
    (pair) => pair.emoji.trim().length > 0 && ID_PATTERN.test(pair.roleId),
  );

  if (pairs.length === 0) {
    return { ok: false, error: 'Añade al menos un par de emoji y rol válido' };
  }

  if (pairs.length > MAX_REACTIONS) {
    return {
      ok: false,
      error: `Un mensaje admite ${MAX_REACTIONS} reacciones. Reparte los pares en varios mensajes.`,
    };
  }

  const duplicated = pairs
    .map((pair) => pair.roleId)
    .filter((roleId, index, list) => list.indexOf(roleId) !== index);

  if (duplicated.length > 0) {
    return { ok: false, error: 'Hay roles repetidos en el mismo mensaje' };
  }

  const created = await prisma.reactionRoleMessage.create({
    data: {
      botId,
      guildId: guild.id,
      channelId: input.channelId,
      title: input.title?.trim().slice(0, 256) || null,
      description: input.description?.trim().slice(0, 2000) || null,
      type: input.type,
      limitCount,
      pairs: {
        create: pairs.map((pair, index) => ({
          emoji: pair.emoji.trim(),
          roleId: pair.roleId,
          label: pair.label?.trim().slice(0, 80) || null,
          style: pair.style ?? 'reaction',
          position: index,
        })),
      },
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'reactionroles.create',
    target: input.channelId,
    after: { pairs: pairs.length, type: input.type },
  });

  return { ok: true, pages: Math.ceil(pairs.length / MAX_REACTIONS), id: created.id };
}

export async function deleteReactionMessage(
  botId: string,
  guildDiscordId: string,
  id: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.reactionRoleMessage.deleteMany({ where: { id, botId, guildId: guild.id } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'reactionroles.delete',
    target: id,
  });

  return { ok: true };
}

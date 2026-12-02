'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { clampInt } from '@/lib/forms';

const ID_PATTERN = /^\d{5,25}$/;

export interface SuggestionConfigInput {
  channelId: string;
  moveChannelId: string;
  limit: number;
  anonymous: boolean;
  dmAuthor: boolean;
  editOriginal: boolean;
}

export async function saveSuggestionConfig(
  botId: string,
  guildDiscordId: string,
  input: SuggestionConfigInput,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const channelId = ID_PATTERN.test(input.channelId.trim()) ? input.channelId.trim() : null;
  if (!channelId) {
    return { ok: false, error: 'El canal de sugerencias es obligatorio' };
  }

  const config = {
    channelId,
    moveChannelId: ID_PATTERN.test(input.moveChannelId.trim()) ? input.moveChannelId.trim() : null,
    limit: clampInt(input.limit, 1, 100, 5),
    anonymous: input.anonymous,
    dmAuthor: input.dmAuthor,
    editOriginal: input.editOriginal,
  };

  await prisma.moduleSetting.upsert({
    where: { guildId_module: { guildId: guild.id, module: 'suggestions' } },
    update: { enabled: true, config: config as never },
    create: {
      botId,
      guildId: guild.id,
      module: 'suggestions',
      enabled: true,
      config: config as never,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'suggestions.update',
    target: guild.discordId,
    after: config,
  });

  return { ok: true };
}

export async function decideSuggestion(
  botId: string,
  guildDiscordId: string,
  suggestionId: string,
  status: string,
  reason: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const allowed = ['approved', 'denied', 'considered', 'implemented'];
  if (!allowed.includes(status)) {
    return { ok: false };
  }

  await prisma.suggestion.updateMany({
    where: { id: suggestionId, botId, guildId: guild.id },
    data: {
      status,
      reason: reason.trim() || null,
      decidedBy: user.id,
      decidedAt: new Date(),
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'suggestions.decide',
    target: suggestionId,
    after: { status, reason },
  });

  return { ok: true };
}

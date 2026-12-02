'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';

const ID_PATTERN = /^\d{5,25}$/;

export async function createSticky(
  botId: string,
  guildDiscordId: string,
  input: { channelId: string; content: string; durationS: number },
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  if (!ID_PATTERN.test(input.channelId.trim())) {
    return { ok: false, error: 'El identificador del canal no es válido' };
  }
  if (!input.content.trim()) {
    return { ok: false, error: 'El contenido es obligatorio' };
  }

  await prisma.stickyMessage.upsert({
    where: { guildId_channelId: { guildId: guild.id, channelId: input.channelId.trim() } },
    update: { content: input.content.trim(), durationS: input.durationS },
    create: {
      botId,
      guildId: guild.id,
      channelId: input.channelId.trim(),
      content: input.content.trim(),
      durationS: input.durationS,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'sticky.save',
    target: input.channelId,
  });

  return { ok: true };
}

export async function deleteSticky(
  botId: string,
  guildDiscordId: string,
  channelId: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.stickyMessage.deleteMany({ where: { botId, guildId: guild.id, channelId } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'sticky.delete',
    target: channelId,
  });

  return { ok: true };
}

export async function createHighlight(
  botId: string,
  guildDiscordId: string,
  input: { userId: string; word: string; mode: string },
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  if (!input.word.trim()) {
    return { ok: false, error: 'La palabra es obligatoria' };
  }
  if (!ID_PATTERN.test(input.userId.trim())) {
    return { ok: false, error: 'El identificador de usuario no es válido' };
  }

  await prisma.highlight.upsert({
    where: {
      botId_guildId_userId_word: {
        botId,
        guildId: guild.id,
        userId: input.userId.trim(),
        word: input.word.trim().toLowerCase(),
      },
    },
    update: { mode: input.mode },
    create: {
      botId,
      guildId: guild.id,
      userId: input.userId.trim(),
      word: input.word.trim().toLowerCase(),
      mode: input.mode,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'highlight.save',
    target: input.word,
  });

  return { ok: true };
}

export async function deleteHighlight(
  botId: string,
  guildDiscordId: string,
  id: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.highlight.deleteMany({ where: { id, botId, guildId: guild.id } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'highlight.delete',
    target: id,
  });

  return { ok: true };
}

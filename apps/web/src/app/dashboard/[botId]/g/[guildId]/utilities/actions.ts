'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { clampInt } from '@/lib/forms';

const ID_PATTERN = /^\d{5,25}$/;
const HIGHLIGHT_MODES = new Set(['dm', 'channel']);

export async function createSticky(
  botId: string,
  guildDiscordId: string,
  input: { channelId: string; content: string; durationS: number },
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  if (!ID_PATTERN.test(input.channelId.trim())) {
    return { ok: false, error: 'El identificador del canal no es válido' };
  }
  const content = input.content.trim();
  if (!content) {
    return { ok: false, error: 'El contenido es obligatorio' };
  }
  if (content.length > 2000) {
    return { ok: false, error: 'El contenido supera los 2000 caracteres de Discord' };
  }
  // Se republica como mínimo cada minuto, que es la frecuencia del ciclo del bot.
  const durationS = clampInt(input.durationS, 60, 30 * 24 * 3600, 86400);

  await prisma.stickyMessage.upsert({
    where: { guildId_channelId: { guildId: guild.id, channelId: input.channelId.trim() } },
    update: { content, durationS },
    create: {
      botId,
      guildId: guild.id,
      channelId: input.channelId.trim(),
      content,
      durationS,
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

  const word = input.word.trim().toLowerCase();
  if (word.length < 2 || word.length > 64) {
    return { ok: false, error: 'La palabra debe tener entre 2 y 64 caracteres' };
  }
  if (!HIGHLIGHT_MODES.has(input.mode)) {
    return { ok: false, error: 'El modo de aviso no es válido' };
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
        word,
      },
    },
    update: { mode: input.mode },
    create: {
      botId,
      guildId: guild.id,
      userId: input.userId.trim(),
      word,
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

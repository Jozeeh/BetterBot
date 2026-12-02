'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { clampInt } from '@/lib/forms';

const ID_PATTERN = /^\d{5,25}$/;
const URL_PATTERN = /^https?:\/\/.+/i;
const HEX_PATTERN = /^#?[0-9a-f]{6}$/i;

export interface LevelCardInput {
  scope: 'server' | 'user';
  userId?: string;
  background: string;
  color: string;
  accent: string;
  opacity: number;
}

export async function saveLevelCard(
  botId: string,
  guildDiscordId: string,
  input: LevelCardInput,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const background = input.background.trim();
  if (background && !URL_PATTERN.test(background)) {
    return { ok: false, error: 'El fondo debe ser una dirección http o https' };
  }

  const color = HEX_PATTERN.test(input.color.trim()) ? input.color.trim() : '';
  const accent = HEX_PATTERN.test(input.accent.trim()) ? input.accent.trim() : '';
  const opacity = clampInt(input.opacity, 0, 100, 100);

  if (input.scope === 'user') {
    if (!input.userId || !ID_PATTERN.test(input.userId.trim())) {
      return { ok: false, error: 'El identificador del miembro no es válido' };
    }
  }

  const userId = input.scope === 'user' ? input.userId!.trim() : null;

  const existing = await prisma.levelCard.findFirst({
    where: { botId, guildId: guild.id, userId },
  });

  const data = {
    background: background || null,
    color: color || null,
    accent: accent || null,
    opacity: input.scope === 'server' ? null : opacity,
  };

  if (existing) {
    await prisma.levelCard.update({ where: { id: existing.id }, data });
  } else {
    await prisma.levelCard.create({
      data: { botId, guildId: guild.id, userId, ...data },
    });
  }

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'levelcard.save',
    target: userId ?? 'server',
    after: { scope: input.scope, hasBackground: Boolean(background) },
  });

  return { ok: true };
}

export async function deleteLevelCard(
  botId: string,
  guildDiscordId: string,
  input: { scope: 'server' | 'user'; userId?: string },
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.levelCard.deleteMany({
    where: {
      botId,
      guildId: guild.id,
      userId: input.scope === 'user' ? (input.userId ?? '') : null,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'levelcard.delete',
    target: input.userId ?? 'server',
  });

  return { ok: true };
}

'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { generatePublicId } from '@betterbot/core';

async function uniquePublicId(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generatePublicId();
    const existing = await prisma.tag.findFirst({
      where: { publicId: candidate },
      select: { id: true },
    });
    if (!existing) {
      return candidate;
    }
  }
  throw new Error('No se pudo generar un identificador único');
}

export async function shareTag(
  botId: string,
  guildDiscordId: string,
  tagName: string,
): Promise<{ ok: boolean; error?: string; publicId?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const tag = await prisma.tag.findFirst({
    where: { botId, guildId: guild.id, name: tagName.toLowerCase() },
  });

  if (!tag) {
    return { ok: false, error: 'El tag no existe' };
  }

  if (tag.nsfw) {
    return { ok: false, error: 'No se puede compartir un tag marcado como NSFW' };
  }

  const publicId = tag.publicId ?? (await uniquePublicId());

  await prisma.tag.update({
    where: { id: tag.id },
    data: { shared: true, publicId },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'tag.share',
    target: tag.name,
    after: { publicId },
  });

  return { ok: true, publicId };
}

export async function unshareTag(
  botId: string,
  guildDiscordId: string,
  tagName: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const tag = await prisma.tag.findFirst({
    where: { botId, guildId: guild.id, name: tagName.toLowerCase() },
  });

  if (!tag) {
    return { ok: false };
  }

  await prisma.tag.update({
    where: { id: tag.id },
    data: { shared: false, publicId: null },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'tag.unshare',
    target: tag.name,
  });

  return { ok: true };
}

/** Indica si el tag puede compartirse, para la interfaz. */
export async function canShare(tag: { nsfw: boolean }): Promise<boolean> {
  return !tag.nsfw;
}

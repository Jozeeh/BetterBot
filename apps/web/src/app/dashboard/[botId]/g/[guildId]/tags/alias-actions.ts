'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';

const NAME_PATTERN = /^[a-z0-9_-]{1,32}$/;

export async function addTagAlias(
  botId: string,
  guildDiscordId: string,
  input: { tagName: string; alias: string },
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const alias = input.alias.trim().toLowerCase();
  if (!NAME_PATTERN.test(alias)) {
    return { ok: false, error: 'El alias debe usar letras, números, guion o guion bajo' };
  }

  const tag = await prisma.tag.findFirst({
    where: { botId, guildId: guild.id, name: input.tagName.toLowerCase() },
  });

  if (!tag) {
    return { ok: false, error: 'El tag no existe' };
  }

  // El alias no puede coincidir con el nombre de otro tag ni con otro alias.
  const conflict = await prisma.tag.findFirst({
    where: { botId, guildId: guild.id, name: alias },
  });
  if (conflict) {
    return { ok: false, error: 'Ya existe un tag con ese nombre' };
  }

  const existingAlias = await prisma.tagAlias.findFirst({
    where: { tag: { guildId: guild.id }, name: alias },
  });
  if (existingAlias) {
    return { ok: false, error: 'Ese alias ya está en uso' };
  }

  await prisma.tagAlias.create({ data: { tagId: tag.id, name: alias } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'tag.alias.create',
    target: alias,
    after: { tag: tag.name },
  });

  return { ok: true };
}

export async function removeTagAlias(
  botId: string,
  guildDiscordId: string,
  aliasId: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const alias = await prisma.tagAlias.findFirst({
    where: { id: aliasId, tag: { guildId: guild.id } },
  });

  if (alias) {
    await prisma.tagAlias.delete({ where: { id: alias.id } });

    await recordAudit({
      userId: user.id,
      botId,
      guildId: guild.id,
      action: 'tag.alias.delete',
      target: alias.name,
    });
  }

  return { ok: true };
}

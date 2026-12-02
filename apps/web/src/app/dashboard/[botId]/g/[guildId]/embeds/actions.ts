'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { validateEmbed, toDiscordEmbed, parseEmbedJson } from '@betterbot/discord';

const ID_PATTERN = /^\d{5,25}$/;

export interface SaveEmbedInput {
  channelId: string;
  raw: string;
  hidden?: boolean;
}

export interface SaveEmbedResult {
  ok: boolean;
  error?: string;
  issues?: string[];
  id?: string;
}

/**
 * Guarda un embed creado desde el panel. El JSON se valida contra los límites de
 * Discord antes de persistirlo, y se normaliza al formato de la API.
 */
export async function saveEmbed(
  botId: string,
  guildDiscordId: string,
  input: SaveEmbedInput,
): Promise<SaveEmbedResult> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  if (!ID_PATTERN.test(input.channelId.trim())) {
    return { ok: false, error: 'El identificador del canal no es válido' };
  }

  const parsed = parseEmbedJson(input.raw);
  if (!parsed.ok || !parsed.draft) {
    return { ok: false, error: 'El JSON no es válido', issues: parsed.errors };
  }

  const validation = validateEmbed(parsed.draft);
  if (!validation.ok) {
    return {
      ok: false,
      error: 'El embed supera los límites de Discord',
      issues: validation.issues.map((issue) => `${issue.path}: ${issue.message}`),
    };
  }

  const normalized = toDiscordEmbed(parsed.draft);

  // Se reutiliza el registro si ya existe para ese canal y mensaje local.
  const existing = await prisma.embedMessage.findFirst({
    where: { botId, guildId: guild.id, channelId: input.channelId.trim() },
    orderBy: { createdAt: 'desc' },
  });

  let id: string;

  if (existing && input.hidden !== undefined) {
    await prisma.embedMessage.update({
      where: { id: existing.id },
      data: { json: normalized as never, hidden: input.hidden },
    });
    id = existing.id;
  } else {
    const created = await prisma.embedMessage.create({
      data: {
        botId,
        guildId: guild.id,
        channelId: input.channelId.trim(),
        messageId: `draft-${Date.now()}`,
        json: normalized as never,
        createdBy: user.id,
        hidden: input.hidden ?? false,
      },
    });
    id = created.id;
  }

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'embed.save',
    target: input.channelId,
    after: { id, characters: validation.characters },
  });

  return { ok: true, id };
}

export async function deleteEmbed(
  botId: string,
  guildDiscordId: string,
  id: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.embedMessage.deleteMany({ where: { id, botId, guildId: guild.id } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'embed.delete',
    target: id,
  });

  return { ok: true };
}

export async function toggleEmbedHidden(
  botId: string,
  guildDiscordId: string,
  id: string,
  hidden: boolean,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.embedMessage.updateMany({
    where: { id, botId, guildId: guild.id },
    data: { hidden },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: hidden ? 'embed.hide' : 'embed.unhide',
    target: id,
  });

  return { ok: true };
}

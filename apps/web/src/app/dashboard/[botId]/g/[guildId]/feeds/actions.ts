'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';

const ID_PATTERN = /^\d{5,25}$/;

export async function createFeed(
  botId: string,
  guildDiscordId: string,
  input: { name: string; roleId: string; channelId: string },
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const name = input.name.trim().toLowerCase();
  if (!name || name.length > 32) {
    return { ok: false, error: 'El nombre del feed debe tener entre 1 y 32 caracteres' };
  }
  if (!ID_PATTERN.test(input.roleId.trim()) || !ID_PATTERN.test(input.channelId.trim())) {
    return { ok: false, error: 'El rol y el canal deben ser identificadores válidos' };
  }

  const existing = await prisma.feed.findFirst({
    where: { botId, guildId: guild.id, name },
  });
  if (existing) {
    return { ok: false, error: 'Ya existe un feed con ese nombre' };
  }

  await prisma.feed.create({
    data: {
      botId,
      guildId: guild.id,
      name,
      roleId: input.roleId.trim(),
      channelId: input.channelId.trim(),
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'feed.create',
    target: name,
  });

  return { ok: true };
}

export async function deleteFeed(
  botId: string,
  guildDiscordId: string,
  name: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.feed.deleteMany({ where: { botId, guildId: guild.id, name } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'feed.delete',
    target: name,
  });

  return { ok: true };
}

export async function createAutofeed(
  botId: string,
  guildDiscordId: string,
  input: { type: string; source: string; channelId: string; template: string },
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const allowed = ['rss', 'reddit', 'youtube', 'twitch'];
  if (!allowed.includes(input.type)) {
    return { ok: false, error: 'Tipo de fuente no válido' };
  }
  const source = input.source.trim();
  if (!source || source.length > 300) {
    return { ok: false, error: 'Indica la fuente' };
  }
  if (input.type === 'rss' && !/^https?:\/\/\S+$/i.test(source)) {
    return { ok: false, error: 'La fuente RSS debe ser una dirección http o https' };
  }
  if (input.template.length > 1000) {
    return { ok: false, error: 'La plantilla no puede superar los 1000 caracteres' };
  }
  if (!ID_PATTERN.test(input.channelId.trim())) {
    return { ok: false, error: 'El canal debe ser un identificador válido' };
  }

  await prisma.autofeed.upsert({
    where: {
      guildId_type_source: {
        guildId: guild.id,
        type: input.type,
        source: input.source.trim(),
      },
    },
    update: { channelId: input.channelId.trim(), template: input.template.trim() || null },
    create: {
      botId,
      guildId: guild.id,
      type: input.type,
      source: input.source.trim(),
      channelId: input.channelId.trim(),
      template: input.template.trim() || null,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'autofeed.save',
    target: input.source,
    after: { type: input.type },
  });

  return { ok: true };
}

export async function deleteAutofeed(
  botId: string,
  guildDiscordId: string,
  id: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.autofeed.deleteMany({ where: { id, botId, guildId: guild.id } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'autofeed.delete',
    target: id,
  });

  return { ok: true };
}

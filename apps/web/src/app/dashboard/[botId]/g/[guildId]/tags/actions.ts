'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { DiscordLimits } from '@betterbot/discord';
import { parse } from '@betterbot/tagscript';

export interface TagInput {
  name: string;
  content: string;
  modOnly: boolean;
  nsfw: boolean;
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 32);
}

export async function saveTag(
  botId: string,
  guildDiscordId: string,
  input: TagInput,
): Promise<{ ok: boolean; error?: string; issues?: string[] }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const name = normalizeName(input.name);
  if (!/^[a-z0-9_-]{1,32}$/.test(name)) {
    return { ok: false, error: 'El nombre debe usar letras, números, guion o guion bajo' };
  }

  if (input.content.length > DiscordLimits.tagContent) {
    return {
      ok: false,
      error: `El contenido supera el máximo de ${DiscordLimits.tagContent} caracteres`,
    };
  }

  const parsed = parse(input.content);
  if (parsed.issues.length > 0) {
    return {
      ok: false,
      error: 'El TagScript contiene errores de sintaxis',
      issues: parsed.issues.map((issue) => `${issue.message} (posición ${issue.position})`),
    };
  }

  const existing = await prisma.tag.findFirst({
    where: { botId, guildId: guild.id, name },
  });

  if (existing) {
    await prisma.tag.update({
      where: { id: existing.id },
      data: { content: input.content, modOnly: input.modOnly, nsfw: input.nsfw },
    });
  } else {
    await prisma.tag.create({
      data: {
        botId,
        guildId: guild.id,
        name,
        content: input.content,
        modOnly: input.modOnly,
        nsfw: input.nsfw,
        ownerId: user.id,
      },
    });
  }

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: existing ? 'tag.update' : 'tag.create',
    target: name,
  });

  return { ok: true };
}

export async function deleteTag(
  botId: string,
  guildDiscordId: string,
  name: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.tag.deleteMany({ where: { botId, guildId: guild.id, name } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'tag.delete',
    target: name,
  });

  return { ok: true };
}

export async function saveTrigger(
  botId: string,
  guildDiscordId: string,
  input: { pattern: string; type: string; response: string; channelId: string },
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const pattern = input.pattern.trim();
  if (pattern.length < 2) {
    return { ok: false, error: 'El patrón es demasiado corto' };
  }

  const allowed = ['strict', 'exact', 'startswith', 'endswith', 'regex'];
  const type = allowed.includes(input.type) ? input.type : 'strict';

  if (type === 'regex') {
    try {
      new RegExp(pattern);
    } catch {
      return { ok: false, error: 'La expresión regular no es válida' };
    }
  }

  if (pattern.length > 200) {
    return { ok: false, error: 'El patrón no puede superar los 200 caracteres' };
  }
  if (!input.response.trim()) {
    return { ok: false, error: 'La respuesta es obligatoria' };
  }
  if (input.response.length > DiscordLimits.tagContent) {
    return {
      ok: false,
      error: `La respuesta supera el máximo de ${DiscordLimits.tagContent} caracteres`,
    };
  }

  const parsed = parse(input.response);
  if (parsed.issues.length > 0) {
    return { ok: false, error: 'La respuesta contiene TagScript no válido' };
  }

  await prisma.trigger.create({
    data: {
      botId,
      guildId: guild.id,
      pattern,
      type,
      response: input.response,
      channelId: /^\d{5,25}$/.test(input.channelId.trim()) ? input.channelId.trim() : null,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'trigger.create',
    target: pattern,
    after: { type },
  });

  return { ok: true };
}

export async function deleteTrigger(
  botId: string,
  guildDiscordId: string,
  id: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.trigger.deleteMany({ where: { id, botId, guildId: guild.id } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'trigger.delete',
    target: id,
  });

  return { ok: true };
}

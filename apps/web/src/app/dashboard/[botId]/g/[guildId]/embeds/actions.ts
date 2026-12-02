'use server';

import { prisma } from '@betterbot/db/client';
import { isModuleEnabled } from '@betterbot/db/modules';
import {
  buildEmbedMessagePayload,
  extractMessageEmbed,
  isOwnMessage,
  isSnowflake,
  messageUrl,
  parseEmbedJson,
  parseMessageReference,
  toDiscordEmbed,
  validateEmbed,
  type ApiMessage,
  type EmbedDraft,
  type SendableChannel,
} from '@betterbot/discord';
import { requireGuildAccess, requireGuildWrite } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import {
  assertChannelInGuild,
  fetchMessage,
  findGuildMessage,
  loadGuildChannels,
  MessageLookupError,
} from '@/lib/discord/guild';
import {
  DiscordApiError,
  describeError,
  discordRequest,
  getBotCredentials,
} from '@/lib/discord/rest';

const MODULE_DISABLED =
  'El módulo de embeds está desactivado en este servidor. Actívalo en Módulos para enviar o editar mensajes.';

export interface EmbedActionResult {
  ok: boolean;
  error?: string;
  issues?: string[];
}

type PreparedEmbed =
  | { ok: true; embed: Record<string, unknown>; characters: number }
  | { ok: false; error: string; issues: string[] };

/** Valida el JSON contra los límites de Discord y lo normaliza al formato de la API. */
function prepareEmbed(raw: string): PreparedEmbed {
  const parsed = parseEmbedJson(raw);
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

  return { ok: true, embed: toDiscordEmbed(parsed.draft), characters: validation.characters };
}

function lookupMessage(error: unknown, fallback: string): string {
  return error instanceof MessageLookupError ? error.message : describeError(error, fallback);
}

// ---------------------------------------------------------------------------
// Plantillas

export interface SaveTemplateInput {
  /** Plantilla que se sobrescribe; sin él se crea una nueva. */
  id?: string | null;
  raw: string;
  /** Mensaje de origen cuando la plantilla se crea a partir de uno enviado. */
  channelId?: string | null;
  messageId?: string | null;
}

export interface SaveTemplateResult extends EmbedActionResult {
  id?: string;
  embed?: Record<string, unknown>;
}

/**
 * Guarda una plantilla de embed. Cada plantilla es independiente: crear una
 * nueva nunca sobrescribe otra, y solo se actualiza la indicada por su ID.
 */
export async function saveEmbedTemplate(
  botId: string,
  guildDiscordId: string,
  input: SaveTemplateInput,
): Promise<SaveTemplateResult> {
  const { user, guild } = await requireGuildWrite(botId, guildDiscordId);

  const prepared = prepareEmbed(input.raw);
  if (!prepared.ok) {
    return { ok: false, error: prepared.error, issues: prepared.issues };
  }

  let id: string;

  if (input.id) {
    const updated = await prisma.embedMessage.updateMany({
      where: { id: input.id, botId, guildId: guild.id },
      data: { json: prepared.embed as never },
    });
    if (updated.count === 0) {
      return { ok: false, error: 'La plantilla ya no existe' };
    }
    id = input.id;
  } else {
    const created = await prisma.embedMessage.create({
      data: {
        botId,
        guildId: guild.id,
        channelId: isSnowflake(input.channelId) ? input.channelId : '',
        messageId: isSnowflake(input.messageId) ? input.messageId : '',
        json: prepared.embed as never,
        createdBy: user.id,
      },
    });
    id = created.id;
  }

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'embed.save',
    target: id,
    after: { id, characters: prepared.characters },
  });

  return { ok: true, id, embed: prepared.embed };
}

export async function deleteEmbed(
  botId: string,
  guildDiscordId: string,
  id: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildWrite(botId, guildDiscordId);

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

// ---------------------------------------------------------------------------
// Canales

export interface ChannelListResult extends EmbedActionResult {
  channels?: SendableChannel[];
  permissionsChecked?: boolean;
}

export async function listEmbedChannels(
  botId: string,
  guildDiscordId: string,
  refresh = false,
): Promise<ChannelListResult> {
  await requireGuildAccess(botId, guildDiscordId);

  try {
    const channels = await loadGuildChannels(botId, guildDiscordId, { refresh });
    return {
      ok: true,
      channels: channels.sendable,
      permissionsChecked: channels.permissionsChecked,
    };
  } catch (error) {
    return { ok: false, error: describeError(error, 'No se pudo cargar la lista de canales') };
  }
}

// ---------------------------------------------------------------------------
// Envío

export interface SendEmbedResult extends EmbedActionResult {
  channelId?: string;
  messageId?: string;
  url?: string;
}

/**
 * Envía una plantilla a un canal como un mensaje nuevo. Una plantilla puede
 * enviarse tantas veces y a tantos canales como se quiera; solo se recuerda el
 * último envío para enlazarlo desde la lista.
 */
export async function sendEmbedTemplate(
  botId: string,
  guildDiscordId: string,
  input: { templateId: string; channelId: string },
): Promise<SendEmbedResult> {
  const { user, guild } = await requireGuildWrite(botId, guildDiscordId);

  if (!(await isModuleEnabled(botId, guildDiscordId, 'embeds'))) {
    return { ok: false, error: MODULE_DISABLED };
  }

  const channelId = input.channelId.trim();
  if (!isSnowflake(channelId)) {
    return { ok: false, error: 'Elige un canal de destino válido' };
  }

  const template = await prisma.embedMessage.findFirst({
    where: { id: input.templateId, botId, guildId: guild.id },
    select: { id: true, json: true },
  });
  if (!template) {
    return { ok: false, error: 'La plantilla ya no existe' };
  }

  const prepared = prepareEmbed(JSON.stringify(template.json ?? {}));
  if (!prepared.ok) {
    return { ok: false, error: prepared.error, issues: prepared.issues };
  }

  let message: ApiMessage;
  try {
    const { token } = await getBotCredentials(botId);
    await assertChannelInGuild(
      token,
      guildDiscordId,
      channelId,
      await loadGuildChannels(botId, guildDiscordId),
    );
    message = await discordRequest<ApiMessage>(
      token,
      'POST',
      `/channels/${channelId}/messages`,
      buildEmbedMessagePayload(prepared.embed),
    );
  } catch (error) {
    if (error instanceof DiscordApiError && error.status === 403) {
      return {
        ok: false,
        error: 'El bot no puede escribir ni insertar enlaces en ese canal. Revisa sus permisos.',
      };
    }
    if (error instanceof DiscordApiError && error.status === 404) {
      return { ok: false, error: 'Ese canal ya no existe o el bot no tiene acceso' };
    }
    return { ok: false, error: lookupMessage(error, 'No se pudo enviar el embed') };
  }

  await prisma.embedMessage.updateMany({
    where: { id: template.id, botId, guildId: guild.id },
    data: { channelId, messageId: message.id },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'embed.send',
    target: channelId,
    after: { templateId: template.id, channelId, messageId: message.id },
  });

  return {
    ok: true,
    channelId,
    messageId: message.id,
    url: messageUrl(guildDiscordId, channelId, message.id),
  };
}

// ---------------------------------------------------------------------------
// Edición de mensajes enviados

export interface LoadMessageResult extends EmbedActionResult {
  channelId?: string;
  messageId?: string;
  draft?: EmbedDraft;
  url?: string;
}

/**
 * Descarga un mensaje del servidor para editar su embed. Solo se aceptan
 * mensajes del propio bot, que son los únicos que Discord le deja editar.
 */
export async function loadEmbedMessage(
  botId: string,
  guildDiscordId: string,
  input: { reference: string; channelHint?: string | null },
): Promise<LoadMessageResult> {
  await requireGuildAccess(botId, guildDiscordId);

  const reference = parseMessageReference(input.reference);
  if (!reference) {
    return {
      ok: false,
      error: 'Pega el ID numérico del mensaje (17 a 20 cifras) o el enlace al mensaje',
    };
  }

  try {
    const { userId } = await getBotCredentials(botId);
    const hint = isSnowflake(input.channelHint) ? input.channelHint : null;
    const found = await findGuildMessage(botId, guildDiscordId, reference, hint);

    if (!isOwnMessage(found.message, userId)) {
      return {
        ok: false,
        error:
          'Ese mensaje no lo envió este bot. Discord solo permite editar los mensajes propios.',
      };
    }

    const extraction = extractMessageEmbed(found.message);
    if (!extraction.ok) {
      return { ok: false, error: extraction.error };
    }

    return {
      ok: true,
      channelId: found.channelId,
      messageId: found.message.id,
      draft: extraction.draft,
      url: messageUrl(guildDiscordId, found.channelId, found.message.id),
    };
  } catch (error) {
    return { ok: false, error: lookupMessage(error, 'No se pudo cargar el mensaje') };
  }
}

/** Sustituye el embed de un mensaje ya enviado por el bot, sin enviar uno nuevo. */
export async function updateEmbedMessage(
  botId: string,
  guildDiscordId: string,
  input: { channelId: string; messageId: string; raw: string },
): Promise<SendEmbedResult> {
  const { user, guild } = await requireGuildWrite(botId, guildDiscordId);

  if (!(await isModuleEnabled(botId, guildDiscordId, 'embeds'))) {
    return { ok: false, error: MODULE_DISABLED };
  }

  if (!isSnowflake(input.channelId) || !isSnowflake(input.messageId)) {
    return { ok: false, error: 'El mensaje indicado no es válido' };
  }

  const prepared = prepareEmbed(input.raw);
  if (!prepared.ok) {
    return { ok: false, error: prepared.error, issues: prepared.issues };
  }

  try {
    const { token, userId } = await getBotCredentials(botId);
    await assertChannelInGuild(
      token,
      guildDiscordId,
      input.channelId,
      await loadGuildChannels(botId, guildDiscordId),
    );

    const current = await fetchMessage(token, input.channelId, input.messageId);
    if (!current) {
      return { ok: false, error: 'El mensaje ya no existe en Discord' };
    }
    if (!isOwnMessage(current, userId)) {
      return {
        ok: false,
        error:
          'Ese mensaje no lo envió este bot. Discord solo permite editar los mensajes propios.',
      };
    }

    await discordRequest<ApiMessage>(
      token,
      'PATCH',
      `/channels/${input.channelId}/messages/${input.messageId}`,
      buildEmbedMessagePayload(prepared.embed),
    );
  } catch (error) {
    return { ok: false, error: lookupMessage(error, 'No se pudo actualizar el mensaje') };
  }

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'embed.update',
    target: input.messageId,
    after: {
      channelId: input.channelId,
      messageId: input.messageId,
      characters: prepared.characters,
    },
  });

  return {
    ok: true,
    channelId: input.channelId,
    messageId: input.messageId,
    url: messageUrl(guildDiscordId, input.channelId, input.messageId),
  };
}

import {
  listSendableChannels,
  type ApiChannel,
  type ApiMessage,
  type ApiRole,
  type MessageReference,
  type PermissionContext,
  type SendableChannel,
} from '@betterbot/discord';
import { DiscordApiError, discordRequest, getBotCredentials } from './rest';

/** Tiempo que se reutiliza la lista de canales de un servidor. */
export const CHANNEL_CACHE_TTL_MS = 5 * 60_000;
/** Canales que se revisan como máximo al buscar un mensaje solo por su ID. */
const MAX_SEARCHED_CHANNELS = 100;
const SEARCH_CONCURRENCY = 4;

export interface GuildChannels {
  /** Canales donde el bot puede publicar embeds, en el orden de Discord. */
  sendable: SendableChannel[];
  /** Todos los canales de texto y anuncios, se puedan usar o no. */
  text: SendableChannel[];
  /** Identificadores de todos los canales del servidor. */
  ids: ReadonlySet<string>;
  /** Falso si no se pudieron comprobar los permisos del bot. */
  permissionsChecked: boolean;
}

const cache = new Map<string, { expiresAt: number; value: GuildChannels }>();

/**
 * Lista los canales del servidor consultando la API REST con el token del bot.
 * El resultado se cachea en memoria unos minutos para no consultar Discord en
 * cada carga de la página.
 */
export async function loadGuildChannels(
  botId: string,
  guildDiscordId: string,
  options: { refresh?: boolean } = {},
): Promise<GuildChannels> {
  const key = `${botId}:${guildDiscordId}`;
  const cached = cache.get(key);
  if (!options.refresh && cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const { token, userId } = await getBotCredentials(botId);

  const [channels, guild, member] = await Promise.all([
    discordRequest<ApiChannel[]>(token, 'GET', `/guilds/${guildDiscordId}/channels`),
    discordRequest<{ owner_id: string; roles: ApiRole[] }>(
      token,
      'GET',
      `/guilds/${guildDiscordId}`,
    ).catch(() => null),
    discordRequest<{ roles: string[] }>(
      token,
      'GET',
      `/guilds/${guildDiscordId}/members/${userId}`,
    ).catch(() => null),
  ]);

  const context: PermissionContext | null =
    guild && member
      ? {
          guildId: guildDiscordId,
          ownerId: guild.owner_id,
          roles: guild.roles,
          member: { userId, roles: member.roles },
        }
      : null;

  const value: GuildChannels = {
    sendable: listSendableChannels(channels, context),
    text: listSendableChannels(channels, null),
    ids: new Set(channels.map((channel) => channel.id)),
    permissionsChecked: context !== null,
  };

  cache.set(key, { expiresAt: Date.now() + CHANNEL_CACHE_TTL_MS, value });
  return value;
}

export interface FoundMessage {
  channelId: string;
  message: ApiMessage;
}

/** Error de búsqueda con un mensaje pensado para mostrarse tal cual. */
export class MessageLookupError extends Error {}

/**
 * Localiza un mensaje del servidor. Si la referencia incluye el canal se
 * consulta directamente; si solo trae el ID, se prueba primero el canal
 * indicado y después el resto de canales de texto.
 */
export async function findGuildMessage(
  botId: string,
  guildDiscordId: string,
  reference: MessageReference,
  channelHint: string | null,
): Promise<FoundMessage> {
  if (reference.guildId && reference.guildId !== guildDiscordId) {
    throw new MessageLookupError('El enlace pertenece a otro servidor');
  }

  const { token } = await getBotCredentials(botId);
  const channels = await loadGuildChannels(botId, guildDiscordId);

  if (reference.channelId) {
    await assertChannelInGuild(token, guildDiscordId, reference.channelId, channels);
    const message = await fetchMessage(token, reference.channelId, reference.messageId);
    if (!message) {
      throw new MessageLookupError('No existe ningún mensaje con ese ID en ese canal');
    }
    return { channelId: reference.channelId, message };
  }

  const textIds = channels.text.map((channel) => channel.id);
  const candidates =
    channelHint && channels.ids.has(channelHint)
      ? [channelHint, ...textIds.filter((id) => id !== channelHint)]
      : textIds;

  const searched = candidates.slice(0, MAX_SEARCHED_CHANNELS);
  for (let start = 0; start < searched.length; start += SEARCH_CONCURRENCY) {
    const batch = searched.slice(start, start + SEARCH_CONCURRENCY);
    const results = await Promise.all(
      batch.map((channelId) => fetchMessage(token, channelId, reference.messageId)),
    );
    const index = results.findIndex((message) => message !== null);
    if (index !== -1) {
      return { channelId: batch[index]!, message: results[index]! };
    }
  }

  throw new MessageLookupError(
    'No se encontró ese mensaje en los canales de texto del servidor. Si está en un hilo o en un canal que el bot no ve, pega el enlace del mensaje.',
  );
}

/**
 * Descarga un mensaje. Devuelve null si no existe o si el bot no puede leer
 * ese canal; el resto de errores se propagan.
 */
export async function fetchMessage(
  token: string,
  channelId: string,
  messageId: string,
): Promise<ApiMessage | null> {
  try {
    return await discordRequest<ApiMessage>(
      token,
      'GET',
      `/channels/${channelId}/messages/${messageId}`,
    );
  } catch (error) {
    if (error instanceof DiscordApiError && (error.status === 404 || error.status === 403)) {
      return null;
    }
    throw error;
  }
}

/**
 * Comprueba que un canal pertenece al servidor. Los hilos no aparecen en la
 * lista de canales, así que se consultan uno a uno.
 */
export async function assertChannelInGuild(
  token: string,
  guildDiscordId: string,
  channelId: string,
  channels: GuildChannels,
): Promise<void> {
  if (channels.ids.has(channelId)) {
    return;
  }

  const channel = await discordRequest<{ guild_id?: string }>(
    token,
    'GET',
    `/channels/${channelId}`,
  ).catch(() => null);

  if (channel?.guild_id !== guildDiscordId) {
    throw new MessageLookupError('Ese canal no pertenece a este servidor');
  }
}

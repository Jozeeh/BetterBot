export interface TwitchStream {
  login: string;
  displayName: string;
  game: string;
  title: string;
  url: string;
}

export interface YouTubeVideo {
  videoId: string;
  title: string;
  channelTitle: string;
  url: string;
}

interface TwitchStreamsResponse {
  data?: Array<{
    user_login?: string;
    user_name?: string;
    game_name?: string;
    title?: string;
  }>;
}

interface YouTubeSearchResponse {
  items?: Array<{
    id?: { videoId?: string };
    snippet?: { title?: string; channelTitle?: string };
  }>;
}

/**
 * Convierte la respuesta de Helix en un mapa por login en minúsculas. Ignora
 * las entradas sin `user_login`, que es el único campo sin el que no se puede
 * asociar el directo con una suscripción.
 */
export function parseTwitchStreams(payload: unknown): Map<string, TwitchStream> {
  const streams = new Map<string, TwitchStream>();
  const data = (payload as TwitchStreamsResponse | null)?.data;

  if (!Array.isArray(data)) {
    return streams;
  }

  for (const entry of data) {
    const login = typeof entry.user_login === 'string' ? entry.user_login : '';
    if (!login) {
      continue;
    }

    streams.set(login.toLowerCase(), {
      login,
      displayName: entry.user_name ?? login,
      game: entry.game_name ?? '',
      title: entry.title ?? '',
      url: `https://twitch.tv/${login}`,
    });
  }

  return streams;
}

/**
 * Extrae el primer vídeo de la respuesta de búsqueda de YouTube. Devuelve null
 * cuando no hay resultado o falta el identificador.
 */
export function parseYouTubeSearch(payload: unknown): YouTubeVideo | null {
  const items = (payload as YouTubeSearchResponse | null)?.items;

  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  const videoId = items[0]?.id?.videoId;
  if (!videoId) {
    return null;
  }

  return {
    videoId,
    title: items[0]?.snippet?.title ?? 'Nuevo vídeo',
    channelTitle: items[0]?.snippet?.channelTitle ?? '',
    url: `https://youtube.com/watch?v=${videoId}`,
  };
}

/**
 * Construye la cadena de consulta de Helix con los canales indicados. Helix
 * admite como máximo 100 valores de `user_login` por llamada.
 */
export function buildTwitchStreamsQuery(logins: string[], maxPerCall = 100): string {
  const params = new URLSearchParams();

  for (const login of logins.slice(0, maxPerCall)) {
    const value = login.trim().toLowerCase();
    if (value.length > 0) {
      params.append('user_login', value);
    }
  }

  return params.toString();
}

/** Construye la consulta de búsqueda de YouTube para un canal. */
export function buildYouTubeQuery(input: {
  channelId: string;
  apiKey: string;
  maxResults?: number;
}): string {
  return new URLSearchParams({
    part: 'snippet',
    channelId: input.channelId,
    order: 'date',
    maxResults: String(input.maxResults ?? 1),
    type: 'video',
    key: input.apiKey,
  }).toString();
}

export interface OAuthTokenResponse {
  access_token?: string;
  expires_in?: number;
  token_type?: string;
}

/** Lee la respuesta de OAuth y calcula la caducidad real del token. */
export function parseTwitchToken(
  payload: unknown,
  now = Date.now(),
): { value: string; expiresAt: number } | null {
  const data = payload as OAuthTokenResponse | null;

  if (!data?.access_token) {
    return null;
  }

  const expiresIn = Number.isFinite(data.expires_in) ? Number(data.expires_in) : 3600;

  return {
    value: data.access_token,
    // Se restan 60 segundos para renovar antes de que caduque de verdad.
    expiresAt: now + expiresIn * 1000 - 60_000,
  };
}

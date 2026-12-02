import { prisma } from '@betterbot/db/client';
import { decryptSecret } from '../crypto/secrets';

const DISCORD_API = 'https://discord.com/api/v10';
const REQUEST_TIMEOUT_MS = 10_000;
/** Espera máxima que se acepta ante un límite de peticiones antes de rendirse. */
const MAX_RETRY_AFTER_MS = 5_000;

/** Error de la API de Discord con el estado HTTP y el código JSON, si lo hay. */
export class DiscordApiError extends Error {
  readonly status: number;
  readonly code: number | null;

  constructor(status: number, code: number | null, message: string) {
    super(message);
    this.name = 'DiscordApiError';
    this.status = status;
    this.code = code;
  }
}

export interface BotCredentials {
  token: string;
  /** Usuario de Discord del bot; coincide con el Application ID. */
  userId: string;
}

/**
 * Descifra el token del bot para hablar con la API REST desde el panel. El
 * token nunca sale del servidor ni se registra.
 */
export async function getBotCredentials(botId: string): Promise<BotCredentials> {
  const appKey = process.env.APP_KEY;
  if (!appKey) {
    throw new DiscordApiError(0, null, 'Falta APP_KEY: no se puede descifrar el token del bot');
  }

  const bot = await prisma.bot.findUnique({
    where: { id: botId },
    select: { tokenEnc: true, discordAppId: true },
  });
  if (!bot) {
    throw new DiscordApiError(0, null, 'El bot no existe');
  }

  try {
    return { token: decryptSecret(bot.tokenEnc, appKey), userId: bot.discordAppId };
  } catch {
    throw new DiscordApiError(0, null, 'No se pudo descifrar el token del bot');
  }
}

/**
 * Llama a la API REST de Discord con el token del bot. Reintenta una vez si
 * Discord pide esperar poco tiempo por límite de peticiones.
 */
export async function discordRequest<T>(
  token: string,
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  body?: unknown,
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(`${DISCORD_API}${path}`, {
        method,
        headers: {
          Authorization: `Bot ${token}`,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new DiscordApiError(0, null, 'No se pudo contactar con la API de Discord');
    }

    if (response.ok) {
      return (await response.json()) as T;
    }

    const payload = (await response.json().catch(() => null)) as {
      code?: number;
      message?: string;
      retry_after?: number;
    } | null;

    if (response.status === 429 && attempt === 0) {
      const waitMs = Math.ceil((payload?.retry_after ?? 1) * 1000);
      if (waitMs <= MAX_RETRY_AFTER_MS) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }
    }

    throw new DiscordApiError(
      response.status,
      typeof payload?.code === 'number' ? payload.code : null,
      describeStatus(response.status, payload?.message),
    );
  }
}

function describeStatus(status: number, detail: string | undefined): string {
  switch (status) {
    case 401:
      return 'Discord rechazó el token del bot: revísalo en la configuración del bot';
    case 403:
      return 'El bot no tiene permisos suficientes en Discord para hacer eso';
    case 404:
      return 'Discord no encontró el recurso solicitado';
    case 429:
      return 'Discord está limitando las peticiones; inténtalo de nuevo en unos segundos';
    default:
      return detail
        ? `Discord respondió con un error: ${detail}`
        : 'Discord respondió con un error';
  }
}

/** Mensaje legible para mostrar en el panel a partir de cualquier error. */
export function describeError(error: unknown, fallback: string): string {
  return error instanceof DiscordApiError ? error.message : fallback;
}

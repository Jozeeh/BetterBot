'use server';

import { isInstalled } from '@/lib/install/state';
import { getSessionUser } from '@/lib/auth/session';
import { buildBotAvatarUrl } from '@/lib/discord/avatar';

const DISCORD_API = 'https://discord.com/api/v10';

export interface BotValidationResult {
  ok: boolean;
  message: string;
  name?: string;
  avatarUrl?: string | null;
  inviteUrl?: string;
}

/**
 * Valida un token de bot consultando la API de Discord antes de guardarlo.
 * El token nunca se registra ni se devuelve en la respuesta.
 */
export async function validateBotToken(payload: {
  token: string;
  appId: string;
}): Promise<BotValidationResult> {
  // Durante la instalación no hay sesión; después solo la usa el alta de bots.
  if ((await isInstalled()) && !(await getSessionUser())) {
    return { ok: false, message: 'Inicia sesión para validar el token' };
  }

  const token = payload.token.trim();
  const appId = payload.appId.trim();

  if (!token || !appId) {
    return { ok: false, message: 'Faltan credenciales del bot' };
  }

  try {
    const response = await fetch(`${DISCORD_API}/users/@me`, {
      headers: { Authorization: `Bot ${token}` },
      cache: 'no-store',
    });

    if (!response.ok) {
      return { ok: false, message: 'El token no es válido o ha sido revocado' };
    }

    const user = (await response.json()) as {
      id: string;
      username: string;
      avatar?: string | null;
    };

    if (user.id !== appId) {
      return { ok: false, message: 'El Application ID no coincide con el token' };
    }

    return {
      ok: true,
      message: 'Credenciales verificadas',
      name: user.username,
      avatarUrl: buildBotAvatarUrl(user),
      inviteUrl: `https://discord.com/oauth2/authorize?client_id=${appId}&scope=bot%20applications.commands`,
    };
  } catch {
    return { ok: false, message: 'No se pudo contactar con la API de Discord' };
  }
}

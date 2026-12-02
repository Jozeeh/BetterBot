import { notFound, redirect } from 'next/navigation';
import { prisma } from '@betterbot/db/client';
import { getSessionUser, type SessionUser } from './session';
import { canWrite, resolveBotRole, type BotRole } from './roles';

export interface BotAccess {
  user: SessionUser;
  role: BotRole;
  canWrite: boolean;
  bot: {
    id: string;
    name: string;
    status: string;
    discordAppId: string;
  };
}

/** Mensaje con el que se rechaza una escritura de un usuario de solo lectura. */
export const READ_ONLY_MESSAGE = 'Tu acceso a este bot es de solo lectura';

/**
 * Error que lanzan las acciones de escritura cuando el rol efectivo no permite
 * modificar el bot. Se lanza en el servidor: ocultar el botón no basta.
 */
export class BotReadOnlyError extends Error {
  constructor() {
    super(READ_ONLY_MESSAGE);
    this.name = 'BotReadOnlyError';
  }
}

/**
 * Filtro de Prisma con los bots que el usuario puede ver: todos si administra la
 * instancia; si no, los propios y aquellos en los que tiene una fila de acceso.
 */
export function accessibleBotsWhere(user: Pick<SessionUser, 'id' | 'isInstanceAdmin'>) {
  if (user.isInstanceAdmin) {
    return {};
  }
  return {
    OR: [{ ownerId: user.id }, { access: { some: { userId: user.id } } }],
  };
}

/**
 * Comprueba que el usuario de la sesión puede ver el bot indicado y devuelve su
 * rol efectivo. Devuelve 404 cuando el usuario no tiene acceso, de modo que no
 * se filtra la existencia de bots ajenos.
 */
export async function requireBotAccess(botId: string): Promise<BotAccess> {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  const bot = await prisma.bot.findUnique({
    where: { id: botId },
    select: {
      id: true,
      name: true,
      status: true,
      discordAppId: true,
      ownerId: true,
      access: { where: { userId: user.id }, select: { role: true }, take: 1 },
    },
  });

  const role = bot ? resolveBotRole(user, bot, bot.access[0]) : null;
  if (!bot || !role) {
    notFound();
  }

  return {
    user,
    role,
    canWrite: canWrite(role),
    bot: { id: bot.id, name: bot.name, status: bot.status, discordAppId: bot.discordAppId },
  };
}

/** Igual que `requireBotAccess`, pero exige un rol con permiso de escritura. */
export async function requireBotWrite(botId: string): Promise<BotAccess> {
  const access = await requireBotAccess(botId);
  if (!access.canWrite) {
    throw new BotReadOnlyError();
  }
  return access;
}

export async function requireGuildAccess(botId: string, guildDiscordId: string) {
  const access = await requireBotAccess(botId);

  const guild = await prisma.guild.findFirst({
    where: { botId, discordId: guildDiscordId },
    select: { id: true, discordId: true, name: true, iconUrl: true, memberCount: true },
  });

  if (!guild) {
    notFound();
  }

  return { ...access, guild };
}

/** Igual que `requireGuildAccess`, pero exige un rol con permiso de escritura. */
export async function requireGuildWrite(botId: string, guildDiscordId: string) {
  const access = await requireGuildAccess(botId, guildDiscordId);
  if (!access.canWrite) {
    throw new BotReadOnlyError();
  }
  return access;
}

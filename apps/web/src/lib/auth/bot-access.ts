import { notFound, redirect } from 'next/navigation';
import { prisma } from '@betterbot/db/client';
import { getSessionUser, type SessionUser } from './session';

export interface BotAccess {
  user: SessionUser;
  bot: {
    id: string;
    name: string;
    status: string;
    discordAppId: string;
  };
}

/**
 * Comprueba que el usuario de la sesión puede administrar el bot indicado.
 * Devuelve 404 cuando el bot no existe para ese usuario, de modo que no se
 * filtra la existencia de bots ajenos.
 */
export async function requireBotAccess(botId: string): Promise<BotAccess> {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  const bot = await prisma.bot.findFirst({
    where: user.isInstanceAdmin ? { id: botId } : { id: botId, ownerId: user.id },
    select: { id: true, name: true, status: true, discordAppId: true },
  });

  if (!bot) {
    notFound();
  }

  return { user, bot };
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

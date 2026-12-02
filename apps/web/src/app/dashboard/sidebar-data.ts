import { prisma } from '@betterbot/db/client';
import { getSessionUser } from '@/lib/auth/session';
import { accessibleBotsWhere } from '@/lib/auth/bot-access';

export interface SidebarGuild {
  discordId: string;
  name: string;
  iconUrl: string | null;
}

export interface SidebarBot {
  id: string;
  name: string;
  status: string;
  avatarUrl: string | null;
  guilds: SidebarGuild[];
}

/**
 * Carga los bots del usuario junto con sus servidores. La barra lateral elige el
 * bot y el servidor activos a partir de la ruta, en el cliente, de modo que no
 * depende de cabeceras inyectadas por el proxy.
 */
export async function loadSidebarData(): Promise<{ bots: SidebarBot[]; username: string }> {
  const user = await getSessionUser();

  if (!user) {
    return { bots: [], username: '' };
  }

  const bots = await prisma.bot.findMany({
    where: accessibleBotsWhere(user),
    select: {
      id: true,
      name: true,
      status: true,
      avatarUrl: true,
      guilds: {
        where: { active: true },
        select: { discordId: true, name: true, iconUrl: true },
        orderBy: { name: 'asc' },
        take: 200,
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return { bots, username: user.username };
}

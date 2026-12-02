import { prisma } from '@betterbot/db/client';
import { getSessionUser } from '@/lib/auth/session';

export interface SidebarBot {
  id: string;
  name: string;
  status: string;
  guilds: Array<{ discordId: string; name: string }>;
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
    where: user.isInstanceAdmin ? {} : { ownerId: user.id },
    select: {
      id: true,
      name: true,
      status: true,
      guilds: {
        where: { active: true },
        select: { discordId: true, name: true },
        orderBy: { name: 'asc' },
        take: 200,
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return { bots, username: user.username };
}

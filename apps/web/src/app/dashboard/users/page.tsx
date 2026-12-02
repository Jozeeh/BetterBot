import { notFound, redirect } from 'next/navigation';
import { prisma } from '@betterbot/db/client';
import { getSessionUser } from '@/lib/auth/session';
import { normalizeAccessRole } from '@/lib/auth/roles';
import { UsersManager, type ManagedUser } from './users-manager';

export const dynamic = 'force-dynamic';

export default async function UsersPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }
  if (!user.isInstanceAdmin) {
    notFound();
  }

  const [users, bots] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        isInstanceAdmin: true,
        disabledAt: true,
        lastLoginAt: true,
        createdAt: true,
        ownedBots: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
        botAccess: {
          select: { role: true, bot: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    }),
    prisma.bot.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, ownerId: true },
    }),
  ]);

  const managed: ManagedUser[] = users.map((entry) => ({
    id: entry.id,
    email: entry.email,
    username: entry.username,
    displayName: entry.displayName,
    isInstanceAdmin: entry.isInstanceAdmin,
    disabled: entry.disabledAt !== null,
    lastLoginAt: entry.lastLoginAt?.toISOString() ?? null,
    createdAt: entry.createdAt.toISOString(),
    ownedBots: entry.ownedBots,
    access: entry.botAccess.map((access) => ({
      botId: access.bot.id,
      botName: access.bot.name,
      role: normalizeAccessRole(access.role),
    })),
  }));

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <header className="mb-8">
        <h1 className="text-xl font-semibold text-text-primary">Usuarios</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Crea cuentas adicionales y decide qué bots puede gestionar cada una. Los administradores
          de la instancia tienen acceso total a todos los bots.
        </p>
      </header>

      <UsersManager currentUserId={user.id} users={managed} bots={bots} />
    </main>
  );
}

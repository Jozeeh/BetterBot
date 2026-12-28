import Link from 'next/link';
import { Avatar, Badge, StatusDot } from '@betterbot/ui';
import { prisma } from '@betterbot/db/client';
import { getSessionUser } from '@/lib/auth/session';
import { accessibleBotsWhere } from '@/lib/auth/bot-access';

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) {
    return null;
  }

  const bots = await prisma.bot.findMany({
    where: accessibleBotsWhere(user),
    orderBy: { createdAt: 'asc' },
    include: {
      _count: { select: { guilds: true } },
    },
  });

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <header className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">Bots conectados</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Cada bot mantiene sus propios servidores y configuración.
          </p>
        </div>
        <Link
          href="/dashboard/bots/new"
          className="inline-flex h-10 shrink-0 items-center rounded-md bg-accent px-4 text-sm font-medium text-on-accent transition-colors hover:bg-accent-hover"
        >
          Añadir bot
        </Link>
      </header>

      {bots.length === 0 ? (
        <div className="rounded-lg border border-border-strong px-6 py-16 text-center">
          <p className="text-sm text-text-secondary">
            Todavía no hay bots conectados. Añade uno para empezar.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {bots.map((bot) => (
            <li key={bot.id}>
              <Link
                href={`/dashboard/${bot.id}`}
                className="flex items-start gap-4 rounded-lg border border-border-subtle bg-surface-raised p-4 transition-colors hover:border-border-strong"
              >
                <Avatar src={bot.avatarUrl} name={bot.name} size="lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-text-primary">
                    {bot.name}
                  </span>
                  {bot.description && (
                    <span className="mt-1 line-clamp-2 block text-xs text-text-secondary">
                      {bot.description}
                    </span>
                  )}
                  <span className="mt-2 flex flex-wrap items-center gap-3">
                    <StatusDot
                      status={
                        bot.status === 'online'
                          ? 'online'
                          : bot.status === 'error'
                            ? 'error'
                            : 'pending'
                      }
                      label={
                        bot.status === 'online'
                          ? 'En línea'
                          : bot.status === 'error'
                            ? 'Error'
                            : 'Pendiente'
                      }
                    />
                    <Badge>
                      {bot._count.guilds === 1 ? '1 servidor' : `${bot._count.guilds} servidores`}
                    </Badge>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

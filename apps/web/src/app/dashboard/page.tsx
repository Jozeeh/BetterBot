import Link from 'next/link';
import { Badge, StatusDot } from '@betterbot/ui';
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
          className="inline-flex h-10 shrink-0 items-center rounded-md bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Añadir bot
        </Link>
      </header>

      {bots.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong px-6 py-16 text-center">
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
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-overlay text-sm font-semibold text-text-secondary">
                  {bot.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-text-primary">
                    {bot.name}
                  </span>
                  <span className="mt-1 flex items-center gap-3">
                    <StatusDot
                      status={
                        bot.status === 'online'
                          ? 'online'
                          : bot.status === 'error'
                            ? 'error'
                            : 'pending'
                      }
                      label={bot.status}
                    />
                    <Badge>{bot._count.guilds} servidores</Badge>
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

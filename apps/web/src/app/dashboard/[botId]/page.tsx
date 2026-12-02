import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Badge, StatusDot } from '@betterbot/ui';
import { prisma } from '@betterbot/db/client';
import { getSessionUser } from '@/lib/auth/session';

export default async function BotPage({ params }: { params: Promise<{ botId: string }> }) {
  const { botId } = await params;
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  const bot = await prisma.bot.findFirst({
    where: user.isInstanceAdmin ? { id: botId } : { id: botId, ownerId: user.id },
    include: {
      guilds: { orderBy: { name: 'asc' }, take: 100 },
      _count: { select: { guilds: true, tags: true, triggers: true, modCases: true } },
    },
  });

  if (!bot) {
    notFound();
  }

  const modules = [
    { key: 'logging', label: 'Registros' },
    { key: 'moderation', label: 'Moderación' },
    { key: 'automod', label: 'Automod' },
    { key: 'roles', label: 'Roles' },
    { key: 'reactionroles', label: 'Reaction roles' },
    { key: 'tags', label: 'Tags' },
    { key: 'triggers', label: 'Triggers' },
    { key: 'embeds', label: 'Embeds' },
    { key: 'welcome', label: 'Bienvenidas' },
    { key: 'starboard', label: 'Starboard' },
    { key: 'feeds', label: 'Feeds' },
    { key: 'levels', label: 'Niveles' },
    { key: 'suggestions', label: 'Sugerencias' },
    { key: 'utilities', label: 'Utilidades' },
  ];

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <nav className="mb-6 text-sm text-text-muted">
        <Link href="/dashboard" className="hover:text-text-primary">
          Bots
        </Link>
        <span className="mx-2">/</span>
        <span className="text-text-secondary">{bot.name}</span>
      </nav>

      <header className="mb-8 flex items-start gap-4">
        <span className="flex size-14 items-center justify-center rounded-full bg-surface-overlay text-base font-semibold text-text-secondary">
          {bot.name.slice(0, 2).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold text-text-primary">{bot.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <StatusDot
              status={
                bot.status === 'online' ? 'online' : bot.status === 'error' ? 'error' : 'pending'
              }
              label={bot.status}
            />
            <Badge>{bot._count.guilds} servidores</Badge>
            <Badge>{bot._count.tags} tags</Badge>
            <Badge>{bot._count.triggers} triggers</Badge>
          </div>
        </div>
        <Link
          href={`/dashboard/${bot.id}/commands`}
          className="inline-flex h-9 shrink-0 items-center rounded-md border border-border-strong px-3 text-sm text-text-secondary transition-colors hover:border-text-muted hover:text-text-primary"
        >
          Comandos
        </Link>
      </header>

      <section className="mb-8">
        <h2 className="mb-3 text-sm font-medium text-text-primary">Servidores</h2>
        {bot.guilds.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong px-4 py-8 text-center text-sm text-text-secondary">
            Este bot todavía no está en ningún servidor.
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {bot.guilds.map((guild) => (
              <li key={guild.id}>
                <Link
                  href={`/dashboard/${bot.id}/g/${guild.discordId}`}
                  className="flex items-center gap-3 rounded-md border border-border-subtle bg-surface-raised px-3 py-2.5 transition-colors hover:border-border-strong"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-overlay text-xs font-medium text-text-secondary">
                    {guild.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-text-primary">
                    {guild.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-1 text-sm font-medium text-text-primary">Módulos</h2>
        <p className="mb-3 text-xs text-text-muted">
          Los módulos se configuran por servidor. Selecciona un servidor para ajustarlos.
        </p>
        <ul className="grid gap-2 sm:grid-cols-3">
          {modules.map((module) => (
            <li
              key={module.key}
              className="rounded-md border border-border-subtle bg-surface-raised px-3 py-3 text-sm text-text-secondary"
            >
              {module.label}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

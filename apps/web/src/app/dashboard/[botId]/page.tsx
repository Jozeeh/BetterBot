import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, StatusDot } from '@betterbot/ui';
import { prisma } from '@betterbot/db/client';
import { requireBotAccess } from '@/lib/auth/bot-access';
import { BOT_ROLE_LABELS } from '@/lib/auth/roles';
import { buildInviteUrl, calculatePermissions } from '@betterbot/discord';

export default async function BotPage({ params }: { params: Promise<{ botId: string }> }) {
  const { botId } = await params;
  const access = await requireBotAccess(botId);

  const bot = await prisma.bot.findUnique({
    where: { id: botId },
    include: {
      guilds: { orderBy: { name: 'asc' }, take: 100 },
      _count: { select: { guilds: true, tags: true, triggers: true, modCases: true } },
    },
  });

  if (!bot) {
    notFound();
  }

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
            <Badge>{bot._count.modCases} casos</Badge>
            <Badge tone={access.canWrite ? 'neutral' : 'warning'}>
              {BOT_ROLE_LABELS[access.role]}
            </Badge>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Link
            href={`/dashboard/${bot.id}/commands`}
            className="inline-flex h-9 items-center rounded-md border border-border-strong px-3 text-sm text-text-secondary transition-colors hover:border-text-muted hover:text-text-primary"
          >
            Comandos
          </Link>
          <Link
            href={`/dashboard/${bot.id}/weblogs`}
            className="inline-flex h-9 items-center rounded-md border border-border-strong px-3 text-sm text-text-secondary transition-colors hover:border-text-muted hover:text-text-primary"
          >
            Weblogs
          </Link>
          <Link
            href={`/dashboard/${bot.id}/personalize`}
            className="inline-flex h-9 items-center rounded-md border border-border-strong px-3 text-sm text-text-secondary transition-colors hover:border-text-muted hover:text-text-primary"
          >
            Personalizar
          </Link>
        </div>
      </header>

      <section className="mb-8 rounded-lg border border-border-subtle bg-surface-raised p-4">
        <p className="text-xs text-text-muted">Enlace de invitación con los permisos necesarios:</p>
        <a
          href={buildInviteUrl(bot.discordAppId)}
          target="_blank"
          rel="noreferrer noopener"
          className="mt-1 block truncate font-mono text-xs text-accent hover:underline"
        >
          {buildInviteUrl(bot.discordAppId)}
        </a>
        <p className="mt-1 text-[11px] text-text-muted">
          Permisos solicitados: {calculatePermissions()}
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-sm font-medium text-text-primary">Servidores</h2>
        {bot.guilds.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong px-4 py-8 text-center text-sm text-text-secondary">
            Este bot todavía no está en ningún servidor. Usa el enlace de invitación.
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
                  <Badge tone={guild.active ? 'success' : 'danger'}>
                    {guild.active ? 'Activo' : 'Inactivo'}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

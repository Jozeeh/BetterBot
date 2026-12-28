import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Avatar, Badge, StatusDot } from '@betterbot/ui';
import { prisma } from '@betterbot/db/client';
import { requireBotAccess } from '@/lib/auth/bot-access';
import { BOT_ROLE_LABELS } from '@/lib/auth/roles';
import { isAlwaysEnabled, isGuildModuleKey } from '@betterbot/db/modules';
import { buildInviteUrl, calculatePermissions } from '@betterbot/discord';
import { guildModules } from '@/app/dashboard/modules';

export default async function BotPage({ params }: { params: Promise<{ botId: string }> }) {
  const { botId } = await params;
  const access = await requireBotAccess(botId);

  const bot = await prisma.bot.findUnique({
    where: { id: botId },
    include: {
      guilds: {
        orderBy: { name: 'asc' },
        take: 100,
        include: { moduleSettings: { select: { module: true, enabled: true } } },
      },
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

      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <Avatar src={bot.avatarUrl} name={bot.name} size="xl" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold text-text-primary">{bot.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <StatusDot
                status={
                  bot.status === 'online' ? 'online' : bot.status === 'error' ? 'error' : 'pending'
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
              <Badge>{bot._count.tags} tags</Badge>
              <Badge>{bot._count.modCases} casos</Badge>
              <Badge tone={access.canWrite ? 'neutral' : 'warning'}>
                {BOT_ROLE_LABELS[access.role]}
              </Badge>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 sm:shrink-0">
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
          <div className="rounded-lg border border-border-strong bg-surface-raised px-6 py-10 text-center">
            <p className="text-sm font-medium text-text-primary">Sin servidores todavía</p>
            <p className="mt-1 text-sm text-text-secondary">
              Invita el bot con el enlace de arriba para verlo aparecer aquí.
            </p>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {bot.guilds.map((guild) => {
              const settings = new Map(
                guild.moduleSettings.map((setting) => [setting.module, setting.enabled]),
              );
              const activeModules = guildModules
                .filter((module) => isGuildModuleKey(module.key))
                .filter(
                  (module) => isAlwaysEnabled(module.key) || settings.get(module.key) === true,
                ).length;

              return (
                <li key={guild.id}>
                  <Link
                    href={`/dashboard/${bot.id}/g/${guild.discordId}`}
                    className="group flex h-full flex-col gap-4 rounded-lg border border-border-subtle bg-surface-raised p-4 transition-colors hover:border-border-strong"
                  >
                    <div className="flex items-start gap-3">
                      <Avatar src={guild.iconUrl} name={guild.name} size="lg" shape="square" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-text-primary">
                          {guild.name}
                        </p>
                        <p className="mt-1 text-xs text-text-secondary">
                          {guild.memberCount} miembros
                        </p>
                      </div>
                      <Badge tone={guild.active ? 'success' : 'danger'}>
                        {guild.active ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-3">
                      <span className="text-xs text-text-muted">
                        {activeModules === 1
                          ? '1 módulo activo'
                          : `${activeModules} módulos activos`}
                      </span>
                      <span className="inline-flex h-8 shrink-0 items-center rounded-md border border-border-strong px-3 text-xs font-medium text-text-secondary transition-colors group-hover:border-text-muted group-hover:text-text-primary">
                        Configurar
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Avatar, Badge } from '@betterbot/ui';
import { prisma } from '@betterbot/db/client';
import { isAlwaysEnabled, isGuildModuleKey } from '@betterbot/db/modules';
import { requireBotAccess } from '@/lib/auth/bot-access';
import { guildModules } from '@/app/dashboard/modules';

export default async function GuildPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  await requireBotAccess(botId);

  const guild = await prisma.guild.findFirst({
    where: { botId, discordId: guildId },
    include: {
      guildConfig: true,
      moduleSettings: true,
    },
  });

  if (!guild) {
    notFound();
  }

  const prefixes: string[] = guild.guildConfig ? JSON.parse(guild.guildConfig.prefixes) : [];

  const modules = guildModules
    .filter((module) => isGuildModuleKey(module.key))
    .map((module) => ({
      key: module.key,
      label: module.label,
      href: `/dashboard/${botId}/g/${guildId}/${module.href}`,
      alwaysOn: isAlwaysEnabled(module.key),
      enabled:
        isAlwaysEnabled(module.key) ||
        (guild.moduleSettings.find((item) => item.module === module.key)?.enabled ?? false),
    }));
  const enabledModules = modules.filter((module) => module.enabled);

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <nav className="mb-6 text-sm text-text-muted">
        <Link href="/dashboard" className="hover:text-text-primary">
          Bots
        </Link>
        <span className="mx-2">/</span>
        <Link href={`/dashboard/${botId}`} className="hover:text-text-primary">
          Bot
        </Link>
        <span className="mx-2">/</span>
        <span className="text-text-secondary">{guild.name}</span>
      </nav>

      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <Avatar src={guild.iconUrl} name={guild.name} size="xl" shape="square" />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold text-text-primary">{guild.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Badge>
                {guild.memberCount === 1 ? '1 miembro' : `${guild.memberCount} miembros`}
              </Badge>
              <Badge tone={guild.active ? 'success' : 'danger'}>
                {guild.active ? 'Activo' : 'Inactivo'}
              </Badge>
              <Badge>
                {enabledModules.length === 1
                  ? '1 módulo activo'
                  : `${enabledModules.length} módulos activos`}
              </Badge>
            </div>
          </div>
        </div>
        <Link
          href={`/dashboard/${botId}/g/${guildId}/setup`}
          className="inline-flex h-10 shrink-0 items-center self-start rounded-md bg-accent px-4 text-sm font-medium text-on-accent transition-colors hover:bg-accent-hover"
        >
          Configuración rápida
        </Link>
      </header>

      <section className="mb-8">
        <h2 className="mb-3 text-sm font-medium text-text-primary">Resumen</h2>
        <dl className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-raised">
          <div className="flex items-center justify-between px-4 py-3">
            <dt className="text-sm text-text-secondary">Prefijos</dt>
            <dd className="font-mono text-xs text-text-primary">
              {prefixes.length ? prefixes.join(', ') : 'Ninguno'}
            </dd>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <dt className="text-sm text-text-secondary">Idioma</dt>
            <dd className="text-sm text-text-primary">{guild.guildConfig?.locale ?? 'Heredado'}</dd>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <dt className="text-sm text-text-secondary">Zona horaria</dt>
            <dd className="text-sm text-text-primary">{guild.guildConfig?.timezone ?? 'UTC'}</dd>
          </div>
        </dl>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 className="text-sm font-medium text-text-primary">Módulos</h2>
          <Link
            href={`/dashboard/${botId}/g/${guildId}/modules`}
            className="text-xs text-accent hover:underline"
          >
            Activar o desactivar módulos
          </Link>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {modules.map((module) => (
            <li
              key={module.key}
              className="rounded-md border border-border-subtle bg-surface-raised transition-colors hover:border-border-strong"
            >
              <Link href={module.href} className="flex items-center justify-between px-4 py-3">
                <span className="text-sm text-text-primary">{module.label}</span>
                <Badge tone={module.enabled ? 'success' : 'neutral'}>
                  {module.alwaysOn ? 'Siempre activo' : module.enabled ? 'Activo' : 'Inactivo'}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

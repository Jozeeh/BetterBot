import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge } from '@betterbot/ui';
import { prisma } from '@betterbot/db/client';
import { requireBotAccess } from '@/lib/auth/bot-access';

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

  const enabledModules = guild.moduleSettings.filter((setting) => setting.enabled);
  const prefixes: string[] = guild.guildConfig ? JSON.parse(guild.guildConfig.prefixes) : [];

  const modules = [
    { key: 'logging', label: 'Registros' },
    { key: 'automod', label: 'Automod' },
    { key: 'moderation', label: 'Moderación' },
    { key: 'auto-purge', label: 'Auto-purge' },
    { key: 'reactionroles', label: 'Reaction roles' },
    { key: 'tags', label: 'Tags' },
    { key: 'welcome', label: 'Bienvenidas' },
    { key: 'levels', label: 'Niveles' },
    { key: 'suggestions', label: 'Sugerencias' },
    { key: 'starboard', label: 'Starboard' },
    { key: 'utilities', label: 'Utilidades' },
    { key: 'voicelink', label: 'Voz y cumpleaños' },
    { key: 'polls', label: 'Encuestas' },
    { key: 'ranks', label: 'Rangos' },
    { key: 'embeds', label: 'Embeds' },
  ];

  const moduleLinks: Record<string, string> = {
    automod: `/dashboard/${botId}/g/${guildId}/automod`,
    moderation: `/dashboard/${botId}/g/${guildId}/moderation`,
    'auto-purge': `/dashboard/${botId}/g/${guildId}/auto-purge`,
    roles: `/dashboard/${botId}/g/${guildId}/roles`,
    reactionroles: `/dashboard/${botId}/g/${guildId}/reactionroles`,
    logging: `/dashboard/${botId}/g/${guildId}/logging`,
    welcome: `/dashboard/${botId}/g/${guildId}/welcome`,
    levels: `/dashboard/${botId}/g/${guildId}/levels`,
    suggestions: `/dashboard/${botId}/g/${guildId}/suggestions`,
    starboard: `/dashboard/${botId}/g/${guildId}/starboard`,
    feeds: `/dashboard/${botId}/g/${guildId}/feeds`,
    utilities: `/dashboard/${botId}/g/${guildId}/utilities`,
    tags: `/dashboard/${botId}/g/${guildId}/tags`,
    voicelink: `/dashboard/${botId}/g/${guildId}/voicelink`,
    polls: `/dashboard/${botId}/g/${guildId}/polls`,
    ranks: `/dashboard/${botId}/g/${guildId}/ranks`,
    embeds: `/dashboard/${botId}/g/${guildId}/embeds`,
  };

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

      <header className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">{guild.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Badge>{guild.memberCount} miembros</Badge>
            <Badge tone={guild.active ? 'success' : 'danger'}>
              {guild.active ? 'Activo' : 'Inactivo'}
            </Badge>
            <Badge>{enabledModules.length} módulos activos</Badge>
          </div>
        </div>
        <Link
          href={`/dashboard/${botId}/g/${guildId}/setup`}
          className="inline-flex h-10 shrink-0 items-center rounded-md bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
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
        <h2 className="mb-3 text-sm font-medium text-text-primary">Módulos</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {modules.map((module) => {
            const setting = guild.moduleSettings.find((item) => item.module === module.key);
            const href = moduleLinks[module.key] ?? null;

            const content = (
              <>
                <span className="text-sm text-text-primary">{module.label}</span>
                <Badge tone={setting?.enabled ? 'success' : 'neutral'}>
                  {setting?.enabled ? 'Activo' : 'Inactivo'}
                </Badge>
              </>
            );

            return (
              <li
                key={module.key}
                className="rounded-md border border-border-subtle bg-surface-raised transition-colors hover:border-border-strong"
              >
                {href ? (
                  <a href={href} className="flex items-center justify-between px-4 py-3">
                    {content}
                  </a>
                ) : (
                  <div className="flex items-center justify-between px-4 py-3">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}

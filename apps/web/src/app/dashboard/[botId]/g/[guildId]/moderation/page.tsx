import Link from 'next/link';
import { Badge } from '@betterbot/ui';
import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { ModerationSettingsForm } from './moderation-settings-form';

const ACTION_LABELS: Record<string, string> = {
  ban: 'Baneo',
  tempban: 'Baneo temporal',
  kick: 'Expulsión',
  timeout: 'Aislamiento',
  mute: 'Silencio',
  untimeout: 'Aislamiento retirado',
  warn: 'Advertencia',
  softban: 'Baneo suave',
};

const ACTION_TONES: Record<string, 'danger' | 'warning' | 'neutral'> = {
  ban: 'danger',
  tempban: 'danger',
  kick: 'warning',
  timeout: 'warning',
  mute: 'warning',
  untimeout: 'neutral',
  warn: 'neutral',
};

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat('es', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(value);
}

export default async function ModerationPage({
  params,
  searchParams,
}: {
  params: Promise<{ botId: string; guildId: string }>;
  searchParams: Promise<{ page?: string; action?: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);
  const query = await searchParams;

  const page = Math.max(1, Number.parseInt(query.page ?? '1', 10) || 1);
  const pageSize = 25;
  const actionFilter = query.action && query.action !== 'all' ? query.action : undefined;

  const where = {
    botId,
    guildId: guild.id,
    ...(actionFilter ? { action: actionFilter } : {}),
  };

  const [cases, total, warnings, actions, moderationConfig, modlog] = await Promise.all([
    prisma.modCase.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.modCase.count({ where }),
    prisma.warning.count({ where: { botId, guildId: guild.id } }),
    prisma.modCase.findMany({
      where: { botId, guildId: guild.id },
      select: { action: true },
      distinct: ['action'],
    }),
    prisma.moduleSetting.findUnique({
      where: { guildId_module: { guildId: guild.id, module: 'moderation' } },
    }),
    prisma.modLog.findFirst({
      where: { botId, guildId: guild.id },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  const settings = (moderationConfig?.config ?? {}) as {
    reportChannelId?: string | null;
    warnThreshold?: number;
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const base = `/dashboard/${botId}/g/${guildId}/moderation`;

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Moderación</h1>
        <p className="mt-1 text-sm text-text-secondary">Historial de sanciones de {guild.name}.</p>
      </header>

      <div id="ajustes" className="mb-6 scroll-mt-6">
        <ModerationSettingsForm
          botId={botId}
          guildDiscordId={guildId}
          initial={{
            reportChannelId: settings.reportChannelId ?? '',
            modlogChannelId: modlog?.channelId ?? '',
            warnThreshold: settings.warnThreshold ?? 0,
          }}
        />
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-border-subtle bg-surface-raised px-4 py-3">
          <p className="text-xs text-text-muted">Casos registrados</p>
          <p className="mt-1 text-lg font-semibold text-text-primary">{total}</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-surface-raised px-4 py-3">
          <p className="text-xs text-text-muted">Advertencias activas</p>
          <p className="mt-1 text-lg font-semibold text-text-primary">{warnings}</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-surface-raised px-4 py-3">
          <p className="text-xs text-text-muted">Página</p>
          <p className="mt-1 text-lg font-semibold text-text-primary">
            {page} / {totalPages}
          </p>
        </div>
      </div>

      <div id="casos" className="mb-4 flex scroll-mt-6 flex-wrap gap-2">
        <Link
          href={`${base}?action=all`}
          className={[
            'rounded-md border px-3 py-1.5 text-xs transition-colors',
            !actionFilter
              ? 'border-accent bg-accent-soft text-text-primary'
              : 'border-border-strong text-text-secondary hover:border-text-muted',
          ].join(' ')}
        >
          Todos
        </Link>
        {actions.map((entry) => (
          <Link
            key={entry.action}
            href={`${base}?action=${entry.action}`}
            className={[
              'rounded-md border px-3 py-1.5 text-xs transition-colors',
              actionFilter === entry.action
                ? 'border-accent bg-accent-soft text-text-primary'
                : 'border-border-strong text-text-secondary hover:border-text-muted',
            ].join(' ')}
          >
            {ACTION_LABELS[entry.action] ?? entry.action}
          </Link>
        ))}
      </div>

      {cases.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border-strong px-4 py-12 text-center text-sm text-text-secondary">
          No hay casos registrados todavía.
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border-subtle">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-raised text-xs uppercase tracking-wide text-text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Caso</th>
                <th className="px-4 py-2.5 font-medium">Acción</th>
                <th className="px-4 py-2.5 font-medium">Miembro</th>
                <th className="px-4 py-2.5 font-medium">Moderador</th>
                <th className="px-4 py-2.5 font-medium">Motivo</th>
                <th className="px-4 py-2.5 font-medium">Fecha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {cases.map((entry) => (
                <tr key={entry.id} className="bg-surface-raised">
                  <td className="px-4 py-2.5 font-mono text-xs text-text-muted">
                    #{entry.caseNumber}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone={ACTION_TONES[entry.action] ?? 'neutral'}>
                      {ACTION_LABELS[entry.action] ?? entry.action}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-text-primary">
                    {entry.targetTag ?? entry.targetId}
                  </td>
                  <td className="px-4 py-2.5 text-text-secondary">{entry.actorTag ?? 'Automod'}</td>
                  <td className="max-w-[18rem] truncate px-4 py-2.5 text-text-secondary">
                    {entry.reason ?? 'Sin motivo'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-text-muted">
                    {formatDate(entry.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm">
          <Link
            href={`${base}?page=${Math.max(1, page - 1)}${actionFilter ? `&action=${actionFilter}` : ''}`}
            className={
              page === 1
                ? 'pointer-events-none text-text-muted'
                : 'text-text-secondary hover:text-text-primary'
            }
          >
            Anterior
          </Link>
          <span className="text-xs text-text-muted">
            {page} de {totalPages}
          </span>
          <Link
            href={`${base}?page=${Math.min(totalPages, page + 1)}${actionFilter ? `&action=${actionFilter}` : ''}`}
            className={
              page === totalPages
                ? 'pointer-events-none text-text-muted'
                : 'text-text-secondary hover:text-text-primary'
            }
          >
            Siguiente
          </Link>
        </nav>
      )}
    </main>
  );
}

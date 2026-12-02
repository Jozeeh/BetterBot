import Link from 'next/link';
import { Badge } from '@betterbot/ui';
import { prisma } from '@betterbot/db/client';
import { requireBotAccess } from '@/lib/auth/bot-access';

const ACTION_LABELS: Record<string, string> = {
  'bot.create': 'Bot creado',
  'bot.profile.update': 'Perfil del bot actualizado',
  'bot.avatar.update': 'Avatar del bot actualizado',
  'bot.banner.update': 'Banner del bot actualizado',
  'guild.setup': 'Configuración rápida',
  'automod.update': 'Automod actualizado',
  'logging.update': 'Registros actualizados',
  'greetings.update': 'Bienvenidas actualizadas',
  'levels.update': 'Niveles actualizados',
  'suggestions.update': 'Sugerencias actualizadas',
  'suggestions.decide': 'Sugerencia decidida',
  'starboard.update': 'Starboard actualizado',
  'autopurge.save': 'Purga guardada',
  'autopurge.remove': 'Purga eliminada',
  'reactionroles.create': 'Reaction roles creados',
  'reactionroles.delete': 'Reaction roles eliminados',
  'autorole.add': 'Autorol añadido',
  'autorole.remove': 'Autorol eliminado',
  'timedrole.add': 'Rol programado añadido',
  'timedrole.remove': 'Rol programado eliminado',
  'sticky.save': 'Mensaje fijado guardado',
  'sticky.delete': 'Mensaje fijado eliminado',
  'highlight.save': 'Destacado guardado',
  'highlight.delete': 'Destacado eliminado',
  'voicelink.save': 'Enlace de voz guardado',
  'voicelink.remove': 'Enlace de voz eliminado',
  'birthday.save': 'Cumpleaños guardado',
  'birthday.remove': 'Cumpleaños eliminado',
  'tag.create': 'Tag creado',
  'tag.update': 'Tag actualizado',
  'tag.delete': 'Tag eliminado',
  'trigger.create': 'Trigger creado',
  'trigger.delete': 'Trigger eliminado',
  'feed.create': 'Feed creado',
  'feed.delete': 'Feed eliminado',
  'autofeed.save': 'Fuente guardada',
  'autofeed.delete': 'Fuente eliminada',
};

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat('es', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'UTC',
  }).format(value);
}

export default async function WeblogsPage({
  params,
  searchParams,
}: {
  params: Promise<{ botId: string }>;
  searchParams: Promise<{ page?: string; action?: string }>;
}) {
  const { botId } = await params;
  const { bot } = await requireBotAccess(botId);
  const query = await searchParams;

  const page = Math.max(1, Number.parseInt(query.page ?? '1', 10) || 1);
  const pageSize = 30;
  const actionFilter = query.action && query.action !== 'all' ? query.action : undefined;

  const where = {
    botId,
    ...(actionFilter ? { action: actionFilter } : {}),
  };

  const [entries, total, actions] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where: { botId },
      select: { action: true },
      distinct: ['action'],
      orderBy: { action: 'asc' },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const base = `/dashboard/${botId}/weblogs`;

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">Weblogs</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Historial de acciones realizadas desde el panel sobre {bot.name}.
          </p>
        </div>
        <Link
          href={`/dashboard/${botId}`}
          className="inline-flex h-9 shrink-0 items-center rounded-md border border-border-strong px-3 text-sm text-text-secondary transition-colors hover:border-text-muted hover:text-text-primary"
        >
          Volver
        </Link>
      </header>

      <div className="mb-4 flex flex-wrap gap-2">
        <Link
          href={`${base}?action=all`}
          className={[
            'rounded-md border px-3 py-1.5 text-xs transition-colors',
            !actionFilter
              ? 'border-accent bg-accent-soft text-text-primary'
              : 'border-border-strong text-text-secondary hover:border-text-muted',
          ].join(' ')}
        >
          Todas
        </Link>
        {actions.slice(0, 12).map((entry) => (
          <Link
            key={entry.action}
            href={`${base}?action=${encodeURIComponent(entry.action)}`}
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

      <p className="mb-3 text-xs text-text-muted">
        {total} {total === 1 ? 'registro' : 'registros'} · página {page} de {totalPages}
      </p>

      {entries.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border-strong px-4 py-12 text-center text-sm text-text-secondary">
          No hay actividad registrada.
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border-subtle">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-raised text-xs uppercase tracking-wide text-text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Fecha</th>
                <th className="px-4 py-2.5 font-medium">Acción</th>
                <th className="px-4 py-2.5 font-medium">Objetivo</th>
                <th className="px-4 py-2.5 font-medium">Origen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {entries.map((entry) => (
                <tr key={entry.id} className="bg-surface-raised">
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-text-muted">
                    {formatDate(entry.createdAt)}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge>{ACTION_LABELS[entry.action] ?? entry.action}</Badge>
                  </td>
                  <td className="max-w-[16rem] truncate px-4 py-2.5 font-mono text-xs text-text-secondary">
                    {entry.target ?? '—'}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-text-secondary">{entry.ip ?? 'Panel'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm">
          <Link
            href={`${base}?page=${Math.max(1, page - 1)}${actionFilter ? `&action=${encodeURIComponent(actionFilter)}` : ''}`}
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
            href={`${base}?page=${Math.min(totalPages, page + 1)}${actionFilter ? `&action=${encodeURIComponent(actionFilter)}` : ''}`}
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

import { notFound, redirect } from 'next/navigation';
import { Badge, Button } from '@betterbot/ui';
import { Markdown } from '@/components/markdown';
import { getSessionUser } from '@/lib/auth/session';
import { getUpdateStatus } from '@/lib/update/check';
import { detectDeployment, isValidReleaseTag, normalizeReleaseTag } from '@/lib/update/deployment';
import { readUpdateState } from '@/lib/update/state';
import { refreshUpdateStatus } from './actions';
import { UpdatePanel } from './update-panel';

export const dynamic = 'force-dynamic';

function formatPublishedAt(value: string | null): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  const formatted = new Intl.DateTimeFormat('es', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(date);
  return `${formatted} UTC`;
}

export default async function UpdatePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }
  if (!user.isInstanceAdmin) {
    notFound();
  }

  const status = await getUpdateStatus();
  const { release } = status;
  const [deployment, initialState] = await Promise.all([detectDeployment(), readUpdateState()]);
  const tag =
    status.updateAvailable && release && isValidReleaseTag(release.tagName)
      ? normalizeReleaseTag(release.tagName)
      : null;

  const stateMessage = status.error
    ? `No se pudo comprobar: ${status.error}`
    : !release
      ? 'Todavía no hay releases publicadas'
      : status.updateAvailable
        ? `Hay una versión nueva disponible: v${status.latest}`
        : 'Estás en la última versión';

  const badgeTone = status.error
    ? 'warning'
    : !release
      ? 'neutral'
      : status.updateAvailable
        ? 'warning'
        : 'success';

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">Actualizaciones</h1>
          <p className="mt-1 text-sm text-text-secondary">
            El panel consulta la última release publicada en GitHub. La comprobación se guarda en
            caché durante una hora.
          </p>
        </div>
        <form action={refreshUpdateStatus} className="sm:shrink-0">
          <Button type="submit" variant="secondary">
            Buscar actualizaciones
          </Button>
        </form>
      </header>

      <section className="mb-6 rounded-lg border border-border-subtle bg-surface-raised p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs text-text-muted">Estado</p>
            <p className="mt-1 text-sm font-medium text-text-primary">{stateMessage}</p>
          </div>
          <Badge tone={badgeTone}>
            {status.error
              ? 'Error'
              : !release
                ? 'Sin releases'
                : status.updateAvailable
                  ? 'Nueva versión'
                  : 'Al día'}
          </Badge>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-border-subtle pt-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-text-muted">Versión actual</dt>
            <dd className="mt-1 font-mono text-sm text-text-primary">v{status.current}</dd>
          </div>
          <div>
            <dt className="text-xs text-text-muted">Última versión publicada</dt>
            <dd className="mt-1 font-mono text-sm text-text-primary">
              {status.latest ? `v${status.latest}` : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-muted">Fecha de publicación</dt>
            <dd className="mt-1 text-sm text-text-primary">
              {formatPublishedAt(release?.publishedAt ?? null)}
            </dd>
          </div>
        </dl>
      </section>

      <UpdatePanel deployment={deployment} tag={tag} initialState={initialState} />

      {release ? (
        <section className="rounded-lg border border-border-subtle bg-surface-raised p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-text-primary">{release.name}</h2>
            <a
              href={release.htmlUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="text-xs text-accent hover:underline"
            >
              Ver release en GitHub
            </a>
          </div>
          {release.notes ? (
            <Markdown markdown={release.notes} />
          ) : (
            <p className="text-sm text-text-secondary">Esta release no incluye notas.</p>
          )}
        </section>
      ) : null}
    </main>
  );
}

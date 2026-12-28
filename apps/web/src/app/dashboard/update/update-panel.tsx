'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { Alert, Badge, Button } from '@betterbot/ui';
import { Check, Circle, Loader2, RefreshCw, X } from 'lucide-react';
import { startUpdate } from './actions';
import {
  RELOAD_AFTER_DONE_MS,
  nextNullPollCount,
  panelStatusMessage,
  shouldReloadAfterDone,
  shouldStopPollingAfterNulls,
} from './panel-logic';
import type { DeploymentInfo } from '@/lib/update/deployment';
import type { UpdateState, UpdateStepState } from '@/lib/update/state';

export interface UpdatePanelProps {
  deployment: DeploymentInfo;
  tag: string | null;
  initialState: UpdateState | null;
}

function StepIcon({ status }: { status: UpdateStepState['status'] }) {
  if (status === 'running') {
    return <Loader2 size={14} className="shrink-0 animate-spin text-accent" />;
  }
  if (status === 'done') {
    return <Check size={14} className="shrink-0 text-success" />;
  }
  if (status === 'error') {
    return <X size={14} className="shrink-0 text-danger" />;
  }
  return <Circle size={14} className="shrink-0 text-text-muted" />;
}

const modeLabels: Record<DeploymentInfo['mode'], string> = {
  git: 'Checkout git',
  docker: 'Docker',
  manual: 'Manual',
  dev: 'Desarrollo',
};

export function UpdatePanel({ deployment, tag, initialState }: UpdatePanelProps) {
  const [updateState, setUpdateState] = useState<UpdateState | null>(initialState);
  const [logLines, setLogLines] = useState<string[]>([]);
  const [polling, setPolling] = useState(initialState?.status === 'running');
  const [starting, setStarting] = useState(false);
  const [finishedHere, setFinishedHere] = useState(false);
  const nullPollsRef = useRef(0);
  const [actionState, formAction, pending] = useActionState(
    async (previousState: { ok: boolean; error?: string } | null, formData: FormData) => {
      const result = await startUpdate(previousState, formData);
      if (result.ok) {
        setFinishedHere(false);
        nullPollsRef.current = 0;
        setUpdateState(null);
        setLogLines([]);
        setStarting(true);
        setPolling(true);
      }
      return result;
    },
    null,
  );

  const canAutoUpdate =
    deployment.mode === 'git' && deployment.clean && deployment.canUpdate && Boolean(tag);

  useEffect(() => {
    if (!shouldReloadAfterDone(updateState?.status ?? null, finishedHere)) {
      return;
    }
    const timer = setTimeout(() => {
      window.location.reload();
    }, RELOAD_AFTER_DONE_MS);
    return () => clearTimeout(timer);
  }, [updateState?.status, finishedHere]);

  useEffect(() => {
    if (!polling) {
      return;
    }

    let cancelled = false;
    async function poll() {
      try {
        const response = await fetch('/api/update/status', { cache: 'no-store' });
        if (!response.ok) {
          return;
        }
        const data = (await response.json()) as {
          state: UpdateState | null;
          log?: string[];
        };
        if (cancelled) {
          return;
        }
        if (data.state) {
          nullPollsRef.current = nextNullPollCount(nullPollsRef.current, data.state);
          setStarting(false);
          if (data.state.status === 'done') {
            setFinishedHere(true);
          }
          setUpdateState(data.state);
        } else {
          nullPollsRef.current = nextNullPollCount(nullPollsRef.current, null);
          if (shouldStopPollingAfterNulls(nullPollsRef.current)) {
            setPolling(false);
            setStarting(false);
          }
        }
        if (Array.isArray(data.log)) {
          setLogLines(data.log);
        }
        if (data.state?.status === 'done' || data.state?.status === 'error') {
          setPolling(false);
        }
      } catch {
        // Se reintenta en el siguiente ciclo.
      }
    }

    const firstPoll = setTimeout(() => {
      void poll();
    }, 600);
    const interval = setInterval(() => {
      void poll();
    }, 2000);

    return () => {
      cancelled = true;
      clearTimeout(firstPoll);
      clearInterval(interval);
    };
  }, [polling]);

  const manualCommands = `git fetch --tags && git checkout ${tag ?? 'vX.Y.Z'} && pnpm install --frozen-lockfile && pnpm build`;

  return (
    <section className="mb-6 rounded-lg border border-border-subtle bg-surface-raised p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-text-primary">Instalación</h2>
          <p className="mt-1 text-xs text-text-secondary">
            Modo detectado: {modeLabels[deployment.mode]}
            {deployment.currentRef ? ` · ${deployment.currentRef}` : ''}
          </p>
        </div>
        <Badge tone={deployment.canUpdate ? 'success' : 'neutral'}>
          {deployment.canUpdate ? 'Actualizable' : 'Sin actualización automática'}
        </Badge>
      </div>

      {canAutoUpdate && (
        <div className="mt-4">
          <form action={formAction}>
            <Button type="submit" loading={pending}>
              <RefreshCw size={15} />
              Actualizar a {tag}
            </Button>
          </form>
          <p className="mt-2 text-xs text-text-secondary">
            Se descargan los cambios, se instalan dependencias y se compila. El panel se reinicia al
            terminar.
          </p>
        </div>
      )}

      {deployment.mode === 'git' && deployment.clean && deployment.canUpdate && !tag && (
        <p className="mt-4 text-sm text-text-secondary">
          No hay ninguna versión nueva disponible para instalar.
        </p>
      )}

      {deployment.mode === 'git' && !deployment.clean && (
        <div className="mt-4 rounded-md border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-text-primary">
          <p className="font-medium">Hay cambios locales sin confirmar en el repositorio.</p>
          <p className="mt-1 text-xs text-text-secondary">
            Confírmalos o descártalos antes de actualizar automáticamente. Estado local:{' '}
            <code className="font-mono text-[11px]">git status --short</code>
          </p>
        </div>
      )}

      {deployment.mode === 'docker' && (
        <div className="mt-4">
          <p className="text-sm text-text-secondary">
            Esta instancia se ejecuta en Docker. Actualiza desde el host con:
          </p>
          <code className="mt-2 block whitespace-pre-wrap break-words rounded-md border border-border-subtle bg-surface-overlay px-3 py-2 font-mono text-[11px] text-text-primary">
            docker compose pull &amp;&amp; docker compose up -d
          </code>
        </div>
      )}

      {(deployment.mode === 'manual' || deployment.mode === 'dev') && (
        <div className="mt-4">
          <p className="text-sm text-text-secondary">
            La actualización automática no está disponible en este despliegue. {deployment.reason}.
          </p>
          <code className="mt-2 block whitespace-pre-wrap break-words rounded-md border border-border-subtle bg-surface-overlay px-3 py-2 font-mono text-[11px] text-text-primary">
            {manualCommands}
          </code>
          <p className="mt-2 text-xs text-text-muted">
            Después de compilar, reinicia el servicio o el panel.
          </p>
        </div>
      )}

      {actionState && !actionState.ok && actionState.error && (
        <div className="mt-4">
          <Alert variant="danger">{actionState.error}</Alert>
        </div>
      )}

      {(updateState || starting) && (
        <div className="mt-5 border-t border-border-subtle pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-text-primary">
              {panelStatusMessage(updateState, starting, finishedHere)}
            </p>
            {updateState && (
              <Badge
                tone={
                  updateState.status === 'error'
                    ? 'danger'
                    : updateState.status === 'done'
                      ? 'success'
                      : 'warning'
                }
              >
                {updateState.status === 'running'
                  ? 'En curso'
                  : updateState.status === 'done'
                    ? 'Completada'
                    : 'Error'}
              </Badge>
            )}
          </div>

          {updateState && (
            <ol className="mt-4 space-y-2">
              {updateState.steps.map((step) => (
                <li key={step.name} className="flex items-start gap-2.5 text-sm">
                  <StepIcon status={step.status} />
                  <span className="min-w-0 flex-1">
                    <span
                      className={
                        step.status === 'pending' ? 'text-text-muted' : 'text-text-primary'
                      }
                    >
                      {step.name}
                    </span>
                    {step.detail && (
                      <span className="mt-0.5 block break-words text-xs text-text-secondary">
                        {step.detail}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          )}

          {logLines.length > 0 && (
            <pre className="mt-4 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border-subtle bg-surface-overlay px-3 py-2 font-mono text-[11px] text-text-secondary">
              {logLines.join('\n')}
            </pre>
          )}
        </div>
      )}
    </section>
  );
}

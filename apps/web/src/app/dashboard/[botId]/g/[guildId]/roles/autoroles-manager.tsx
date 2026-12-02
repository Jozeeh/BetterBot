'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Input } from '@betterbot/ui';
import { addAutorole, addTimedRole, removeAutorole, removeTimedRole } from './actions';

export interface AutoroleEntry {
  roleId: string;
}

export interface TimedRoleEntry {
  roleId: string;
  delayS: number;
}

export function AutorolesManager({
  botId,
  guildDiscordId,
  autoroles,
  timedroles,
}: {
  botId: string;
  guildDiscordId: string;
  autoroles: AutoroleEntry[];
  timedroles: TimedRoleEntry[];
}) {
  const [auto, setAuto] = useState(autoroles);
  const [timed, setTimed] = useState(timedroles);
  const [roleId, setRoleId] = useState('');
  const [delayHours, setDelayHours] = useState(24);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleAddAutorole() {
    setBusy(true);
    setError(null);
    const result = await addAutorole(botId, guildDiscordId, roleId.trim());
    if (!result.ok) {
      setError(result.error ?? 'No se pudo añadir');
      setBusy(false);
      return;
    }
    setAuto((current) => [...current, { roleId: roleId.trim() }]);
    setRoleId('');
    setBusy(false);
  }

  async function handleRemoveAutorole(target: string) {
    await removeAutorole(botId, guildDiscordId, target);
    setAuto((current) => current.filter((entry) => entry.roleId !== target));
  }

  async function handleAddTimed() {
    setBusy(true);
    setError(null);
    const result = await addTimedRole(botId, guildDiscordId, roleId.trim(), delayHours * 3600);
    if (!result.ok) {
      setError(result.error ?? 'No se pudo añadir');
      setBusy(false);
      return;
    }
    setTimed((current) => {
      const filtered = current.filter((entry) => entry.roleId !== roleId.trim());
      return [...filtered, { roleId: roleId.trim(), delayS: delayHours * 3600 }];
    });
    setRoleId('');
    setBusy(false);
  }

  async function handleRemoveTimed(target: string) {
    await removeTimedRole(botId, guildDiscordId, target);
    setTimed((current) => current.filter((entry) => entry.roleId !== target));
  }

  return (
    <div id="autoroles" className="scroll-mt-6 space-y-6">
      <div className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <h2 className="mb-4 text-sm font-medium text-text-primary">Añadir rol</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Identificador del rol"
            value={roleId}
            onChange={(event) => setRoleId(event.target.value)}
            placeholder="123456789012345678"
          />
          <Input
            label="Retraso en horas (solo roles programados)"
            type="number"
            min={1}
            max={8760}
            value={delayHours}
            onChange={(event) => setDelayHours(Number(event.target.value))}
          />
        </div>
        {error && (
          <div className="mt-4">
            <Alert variant="danger">{error}</Alert>
          </div>
        )}
        <div className="mt-4 flex justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={handleAddAutorole}
            loading={busy}
            disabled={!roleId.trim()}
          >
            Añadir como autorol
          </Button>
          <Button type="button" onClick={handleAddTimed} loading={busy} disabled={!roleId.trim()}>
            Añadir programado
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <section>
          <h2 className="mb-3 text-sm font-medium text-text-primary">Autoroles</h2>
          {auto.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-xs text-text-secondary">
              Sin autoroles
            </p>
          ) : (
            <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-raised">
              {auto.map((entry) => (
                <li key={entry.roleId} className="flex items-center justify-between px-3 py-2.5">
                  <span className="font-mono text-xs text-text-primary">{entry.roleId}</span>
                  <button
                    type="button"
                    onClick={() => void handleRemoveAutorole(entry.roleId)}
                    className="text-xs text-danger hover:opacity-80"
                  >
                    Quitar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-sm font-medium text-text-primary">Roles programados</h2>
          {timed.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-xs text-text-secondary">
              Sin roles programados
            </p>
          ) : (
            <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-raised">
              {timed.map((entry) => (
                <li key={entry.roleId} className="flex items-center justify-between px-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block font-mono text-xs text-text-primary">
                      {entry.roleId}
                    </span>
                    <span className="text-[11px] text-text-muted">
                      tras {Math.round(entry.delayS / 3600)} h
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRemoveTimed(entry.roleId)}
                    className="text-xs text-danger hover:opacity-80"
                  >
                    Quitar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="text-xs text-text-muted">
        Los roles pegados se restauran automáticamente cuando un miembro vuelve al servidor.
      </p>
    </div>
  );
}

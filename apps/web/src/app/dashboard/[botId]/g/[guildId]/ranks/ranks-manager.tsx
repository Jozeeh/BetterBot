'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Input } from '@betterbot/ui';
import { deleteRank, saveRank } from './actions';

export interface RankRow {
  id: string;
  name: string;
  roleId: string;
  position: number;
}

export function RanksManager({
  botId,
  guildDiscordId,
  ranks,
}: {
  botId: string;
  guildDiscordId: string;
  ranks: RankRow[];
}) {
  const [items, setItems] = useState(ranks);
  const [name, setName] = useState('');
  const [roleId, setRoleId] = useState('');
  const [position, setPosition] = useState(ranks.length + 1);
  const [editing, setEditing] = useState<string | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setName('');
    setRoleId('');
    setPosition(items.length + 1);
    setEditing(null);
    setIssues([]);
  }

  async function handleSave() {
    setBusy(true);
    setError(null);
    setIssues([]);

    try {
      const result = await saveRank(botId, guildDiscordId, {
        id: editing ?? undefined,
        name,
        roleId,
        position,
      });

      if (!result.ok) {
        setError(result.error ?? 'No se pudo guardar');
        setIssues(result.issues ?? []);
        return;
      }

      const normalized = name.trim().toLowerCase();

      setItems((current) => {
        if (editing) {
          return current
            .map((entry) =>
              entry.id === editing
                ? { ...entry, name: normalized, roleId: roleId.trim(), position }
                : entry,
            )
            .sort((left, right) => right.position - left.position);
        }
        return [
          ...current,
          { id: `local-${Date.now()}`, name: normalized, roleId: roleId.trim(), position },
        ].sort((left, right) => right.position - left.position);
      });

      reset();
    } catch {
      setError('No se pudo guardar el rango');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(entry: RankRow) {
    await deleteRank(botId, guildDiscordId, entry.id);
    setItems((current) => current.filter((item) => item.id !== entry.id));
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <h2 className="mb-4 text-sm font-medium text-text-primary">
          {editing ? 'Editar rango' : 'Nuevo rango'}
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Nombre"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="plata"
          />
          <Input
            label="Identificador del rol"
            value={roleId}
            onChange={(event) => setRoleId(event.target.value)}
            placeholder="123456789012345678"
          />
          <Input
            label="Posición (mayor = más alto)"
            type="number"
            min={0}
            max={100}
            value={position}
            onChange={(event) => setPosition(Number(event.target.value))}
          />
        </div>

        {error && (
          <div className="mt-4">
            <Alert variant="danger">
              <p>{error}</p>
              {issues.length > 0 && (
                <ul className="mt-1 list-inside list-disc">
                  {issues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              )}
            </Alert>
          </div>
        )}

        <div className="mt-4 flex justify-end gap-3">
          {editing && (
            <Button type="button" variant="ghost" onClick={reset}>
              Cancelar
            </Button>
          )}
          <Button
            type="button"
            onClick={handleSave}
            loading={busy}
            disabled={!name.trim() || !roleId.trim()}
          >
            {editing ? 'Guardar cambios' : 'Añadir rango'}
          </Button>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium text-text-primary">Rangos ({items.length})</h2>
        {items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong px-4 py-8 text-center text-sm text-text-secondary">
            No hay rangos configurados.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-raised">
            {items.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm text-text-primary">{entry.name}</p>
                  <p className="mt-0.5 font-mono text-xs text-text-muted">{entry.roleId}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge>Posición {entry.position}</Badge>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(entry.id);
                      setName(entry.name);
                      setRoleId(entry.roleId);
                      setPosition(entry.position);
                    }}
                    className="text-xs text-accent hover:underline"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(entry)}
                    className="text-xs text-danger hover:opacity-80"
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Input, Select } from '@betterbot/ui';
import { deleteLevelCard, saveLevelCard, type LevelCardInput } from './card-actions';

export interface CardRow {
  id: string;
  userId: string | null;
  background: string | null;
  color: string | null;
  opacity: number | null;
}

export function LevelCardManager({
  botId,
  guildDiscordId,
  cards,
}: {
  botId: string;
  guildDiscordId: string;
  cards: CardRow[];
}) {
  const [items, setItems] = useState(cards);
  const [values, setValues] = useState<LevelCardInput>({
    scope: 'server',
    userId: '',
    background: '',
    color: '',
    accent: '',
    opacity: 100,
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSave() {
    setBusy(true);
    setError(null);
    setSaved(false);

    try {
      const result = await saveLevelCard(botId, guildDiscordId, values);
      if (!result.ok) {
        setError(result.error ?? 'No se pudo guardar');
        return;
      }

      const userId = values.scope === 'user' ? (values.userId ?? '').trim() : null;

      setItems((current) => {
        const filtered = current.filter((item) => item.userId !== userId);
        return [
          ...filtered,
          {
            id: `local-${Date.now()}`,
            userId,
            background: values.background.trim() || null,
            color: values.color.trim() || null,
            opacity: values.scope === 'user' ? values.opacity : null,
          },
        ];
      });
      setSaved(true);
      setValues({ ...values, background: '', color: '', accent: '' });
    } catch {
      setError('No se pudo guardar la tarjeta');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="tarjetas"
      className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
    >
      <h2 className="mb-1 text-sm font-medium text-text-primary">Tarjetas de nivel</h2>
      <p className="mb-4 text-xs text-text-muted">
        El fondo del servidor se aplica a quien no tenga uno propio.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Ámbito"
          value={values.scope}
          onChange={(event) =>
            setValues({ ...values, scope: event.target.value as 'server' | 'user' })
          }
        >
          <option value="server">Todo el servidor</option>
          <option value="user">Un miembro</option>
        </Select>

        {values.scope === 'user' && (
          <Input
            label="Miembro"
            value={values.userId ?? ''}
            onChange={(event) => setValues({ ...values, userId: event.target.value })}
            placeholder="ID del usuario"
          />
        )}

        <Input
          label="Fondo (URL)"
          value={values.background}
          onChange={(event) => setValues({ ...values, background: event.target.value })}
          placeholder="https://ejemplo.com/fondo.png"
        />
        <Input
          label="Color de la barra"
          value={values.color}
          onChange={(event) => setValues({ ...values, color: event.target.value })}
          placeholder="5865f2"
        />
        <Input
          label="Color del texto"
          value={values.accent}
          onChange={(event) => setValues({ ...values, accent: event.target.value })}
          placeholder="eef1f6"
        />

        {values.scope === 'user' && (
          <Input
            label="Opacidad del fondo (%)"
            type="number"
            min={0}
            max={100}
            value={values.opacity}
            onChange={(event) => setValues({ ...values, opacity: Number(event.target.value) })}
          />
        )}
      </div>

      {error && (
        <div className="mt-4">
          <Alert variant="danger">{error}</Alert>
        </div>
      )}
      {saved && (
        <div className="mt-4">
          <Alert variant="success">Tarjeta guardada.</Alert>
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <Button type="button" onClick={handleSave} loading={busy}>
          Guardar tarjeta
        </Button>
      </div>

      {items.length > 0 && (
        <ul className="mt-4 divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {items.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between px-3 py-2.5">
              <span className="min-w-0">
                <span className="block text-xs text-text-primary">
                  {entry.userId ? `Miembro ${entry.userId}` : 'Servidor'}
                </span>
                <span className="block truncate text-[11px] text-text-muted">
                  {entry.background ?? 'Fondo por defecto'}
                </span>
              </span>
              <div className="flex shrink-0 items-center gap-3">
                {entry.userId === null && <Badge tone="success">Predeterminada</Badge>}
                <button
                  type="button"
                  onClick={async () => {
                    await deleteLevelCard(botId, guildDiscordId, {
                      scope: entry.userId ? 'user' : 'server',
                      userId: entry.userId ?? undefined,
                    });
                    setItems((current) => current.filter((item) => item.id !== entry.id));
                  }}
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
  );
}

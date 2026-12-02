'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Input } from '@betterbot/ui';
import { decideSuggestion, saveSuggestionConfig, type SuggestionConfigInput } from './actions';

export interface SuggestionEntry {
  id: string;
  number: number;
  content: string;
  status: string;
  authorId: string;
  votes: number;
  downvotes: number;
  createdAt: string;
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente',
  approved: 'Aprobada',
  denied: 'Rechazada',
  considered: 'En estudio',
  implemented: 'Implementada',
};

const STATUS_TONES: Record<string, 'neutral' | 'success' | 'danger' | 'warning'> = {
  pending: 'neutral',
  approved: 'success',
  denied: 'danger',
  considered: 'warning',
  implemented: 'success',
};

export function SuggestionsManager({
  botId,
  guildDiscordId,
  initial,
  suggestions,
}: {
  botId: string;
  guildDiscordId: string;
  initial: SuggestionConfigInput;
  suggestions: SuggestionEntry[];
}) {
  const [values, setValues] = useState(initial);
  const [items, setItems] = useState(suggestions);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [reason, setReason] = useState('');

  function update<K extends keyof SuggestionConfigInput>(key: K, value: SuggestionConfigInput[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const result = await saveSuggestionConfig(botId, guildDiscordId, values);
      if (!result.ok) {
        setError(result.error ?? 'No se pudo guardar');
        return;
      }
      setSaved(true);
    } catch {
      setError('No se pudo guardar la configuración');
    } finally {
      setSaving(false);
    }
  }

  async function handleDecision(suggestion: SuggestionEntry, status: string) {
    await decideSuggestion(botId, guildDiscordId, suggestion.id, status, reason);
    setItems((current) =>
      current.map((entry) => (entry.id === suggestion.id ? { ...entry, status } : entry)),
    );
    setReason('');
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <h2 className="mb-4 text-sm font-medium text-text-primary">Configuración</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Canal de sugerencias"
            value={values.channelId}
            onChange={(event) => update('channelId', event.target.value)}
            placeholder="123456789012345678"
          />
          <Input
            label="Canal de decisiones"
            value={values.moveChannelId}
            onChange={(event) => update('moveChannelId', event.target.value)}
            placeholder="Opcional"
          />
          <Input
            label="Diferencia de votos para cambiar el color"
            type="number"
            min={1}
            max={100}
            value={values.limit}
            onChange={(event) => update('limit', Number(event.target.value))}
          />
        </div>

        <div className="mt-4 space-y-2">
          {[
            { key: 'anonymous' as const, label: 'Permitir sugerencias anónimas' },
            { key: 'dmAuthor' as const, label: 'Avisar por privado al autor' },
            { key: 'editOriginal' as const, label: 'Editar la sugerencia original al decidir' },
          ].map((option) => (
            <label key={option.key} className="flex items-center gap-3 text-sm text-text-secondary">
              <input
                type="checkbox"
                checked={values[option.key]}
                onChange={(event) => update(option.key, event.target.checked)}
                className="size-4 rounded border-border-strong"
              />
              {option.label}
            </label>
          ))}
        </div>

        {error && (
          <div className="mt-4">
            <Alert variant="danger">{error}</Alert>
          </div>
        )}
        {saved && (
          <div className="mt-4">
            <Alert variant="success">Configuración guardada.</Alert>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <Button type="button" onClick={handleSave} loading={saving}>
            Guardar cambios
          </Button>
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-medium text-text-primary">Sugerencias</h2>
          <Input
            aria-label="Motivo de la decisión"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Motivo de la decisión"
            className="max-w-xs"
          />
        </div>

        {items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong px-4 py-8 text-center text-sm text-text-secondary">
            No hay sugerencias registradas.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-raised">
            {items.map((entry) => (
              <li key={entry.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm text-text-primary">
                      #{entry.number} — {entry.content}
                    </p>
                    <p className="mt-0.5 text-xs text-text-muted">
                      A favor: {entry.votes} · En contra: {entry.downvotes} · autor {entry.authorId}
                    </p>
                  </div>
                  <Badge tone={STATUS_TONES[entry.status] ?? 'neutral'}>
                    {STATUS_LABELS[entry.status] ?? entry.status}
                  </Badge>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {['approved', 'denied', 'considered', 'implemented'].map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => void handleDecision(entry, status)}
                      className="rounded-md border border-border-strong px-2 py-1 text-xs text-text-secondary transition-colors hover:border-text-muted"
                    >
                      {STATUS_LABELS[status]}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

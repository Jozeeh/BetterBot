'use client';

import { useState } from 'react';
import { Alert, Button, Input } from '@betterbot/ui';
import { saveStarboard, type StarboardInput } from './actions';

export function StarboardForm({
  botId,
  guildDiscordId,
  initial,
  posts,
}: {
  botId: string;
  guildDiscordId: string;
  initial: StarboardInput;
  posts: number;
}) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function update<K extends keyof StarboardInput>(key: K, value: StarboardInput[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const result = await saveStarboard(botId, guildDiscordId, values);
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

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <p className="mb-4 text-xs text-text-muted">{posts} publicaciones destacadas.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Canal del starboard"
            value={values.channelId}
            onChange={(event) => update('channelId', event.target.value)}
            placeholder="123456789012345678"
          />
          <Input
            label="Emoji"
            value={values.emoji}
            onChange={(event) => update('emoji', event.target.value)}
            placeholder="⭐"
          />
          <Input
            label="Estrellas necesarias"
            type="number"
            min={1}
            max={100}
            value={values.threshold}
            onChange={(event) => update('threshold', Number(event.target.value))}
          />
        </div>

        <div className="mt-4 space-y-2">
          {[
            { key: 'nsfw' as const, label: 'Permitir contenido sensible' },
            { key: 'allowSelf' as const, label: 'Permitir destacar tus propios mensajes' },
            { key: 'autostar' as const, label: 'Destacar automáticamente al reaccionar' },
            { key: 'locked' as const, label: 'Bloquear nuevos destacados' },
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
    </div>
  );
}

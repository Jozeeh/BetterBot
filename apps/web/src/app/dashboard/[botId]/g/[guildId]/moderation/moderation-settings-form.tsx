'use client';

import { useState } from 'react';
import { Alert, Button, Input } from '@betterbot/ui';
import { saveModerationSettings, type ModerationSettingsInput } from './actions';

export function ModerationSettingsForm({
  botId,
  guildDiscordId,
  initial,
}: {
  botId: string;
  guildDiscordId: string;
  initial: ModerationSettingsInput;
}) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const result = await saveModerationSettings(botId, guildDiscordId, values);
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
    <div className="space-y-4 rounded-lg border border-border-subtle bg-surface-raised p-6">
      <h2 className="text-sm font-medium text-text-primary">Ajustes de moderación</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Input
          label="Canal de reportes"
          value={values.reportChannelId}
          onChange={(event) => setValues({ ...values, reportChannelId: event.target.value })}
          placeholder="ID del canal"
        />
        <Input
          label="Canal de modlogs"
          value={values.modlogChannelId}
          onChange={(event) => setValues({ ...values, modlogChannelId: event.target.value })}
          placeholder="ID del canal"
        />
        <Input
          label="Umbral de advertencias"
          type="number"
          min={0}
          max={50}
          value={values.warnThreshold}
          onChange={(event) => setValues({ ...values, warnThreshold: Number(event.target.value) })}
          hint="0 desactiva el castigo automático"
        />
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {saved && <Alert variant="success">Configuración guardada.</Alert>}

      <div className="flex justify-end">
        <Button type="button" onClick={handleSave} loading={saving}>
          Guardar ajustes
        </Button>
      </div>
    </div>
  );
}

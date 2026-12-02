'use client';

import { useState } from 'react';
import { Alert, Button, Input, Select } from '@betterbot/ui';
import { saveAutomodChannels, type AutomodChannelsInput } from './channels-actions';

const PUNISHMENTS = [
  { value: 'delete', label: 'Eliminar el mensaje' },
  { value: 'warn', label: 'Advertir' },
  { value: 'timeout', label: 'Aislar temporalmente' },
  { value: 'kick', label: 'Expulsar' },
  { value: 'ban', label: 'Banear' },
  { value: 'message', label: 'Enviar aviso' },
];

export function AutomodChannelsForm({
  botId,
  guildDiscordId,
  initial,
}: {
  botId: string;
  guildDiscordId: string;
  initial: AutomodChannelsInput;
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
      const result = await saveAutomodChannels(botId, guildDiscordId, values);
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
    <div
      id="canales-especiales"
      className="scroll-mt-6 space-y-4 rounded-lg border border-border-subtle bg-surface-raised p-6"
    >
      <h2 className="text-sm font-medium text-text-primary">Canales especiales</h2>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Canales trampa"
          value={values.honeypotChannels}
          onChange={(event) => setValues({ ...values, honeypotChannels: event.target.value })}
          hint="Identificadores separados por comas"
          placeholder="123456789012345678"
        />
        <Input
          label="Canales solo multimedia"
          value={values.mediaOnlyChannels}
          onChange={(event) => setValues({ ...values, mediaOnlyChannels: event.target.value })}
          hint="Solo se permiten imágenes o enlaces"
          placeholder="123456789012345678"
        />
        <Select
          label="Castigo en canal trampa"
          value={values.honeypotPunishment}
          onChange={(event) => setValues({ ...values, honeypotPunishment: event.target.value })}
        >
          {PUNISHMENTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {saved && <Alert variant="success">Canales guardados.</Alert>}

      <div className="flex justify-end">
        <Button type="button" onClick={handleSave} loading={saving}>
          Guardar canales
        </Button>
      </div>
    </div>
  );
}

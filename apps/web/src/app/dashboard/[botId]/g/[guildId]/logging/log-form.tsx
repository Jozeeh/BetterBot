'use client';

import { useState } from 'react';
import { Alert, Button, Input } from '@betterbot/ui';
import { LOG_EVENT_GROUPS, LOG_EVENT_LABELS, LOG_EVENTS } from './events-meta';
import { saveLogConfig, type LogConfigInput } from './actions';

export function LogForm({
  botId,
  guildDiscordId,
  initial,
}: {
  botId: string;
  guildDiscordId: string;
  initial: LogConfigInput;
}) {
  const [values, setValues] = useState<LogConfigInput>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function setChannel(key: keyof LogConfigInput, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function toggleEvent(key: string) {
    setValues((current) => ({
      ...current,
      events: current.events.includes(key)
        ? current.events.filter((entry) => entry !== key)
        : [...current.events, key],
    }));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const result = await saveLogConfig(botId, guildDiscordId, values);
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
      <section
        id="canales"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <h2 className="mb-4 text-sm font-medium text-text-primary">Canales</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Canal por defecto"
            value={values.channelId}
            onChange={(event) => setChannel('channelId', event.target.value)}
            placeholder="123456789012345678"
          />
          <Input
            label="Canal de mensajes"
            value={values.messageChannelId}
            onChange={(event) => setChannel('messageChannelId', event.target.value)}
            placeholder="Opcional"
          />
          <Input
            label="Canal de miembros"
            value={values.memberChannelId}
            onChange={(event) => setChannel('memberChannelId', event.target.value)}
            placeholder="Opcional"
          />
          <Input
            label="Canal de entradas y salidas"
            value={values.joinChannelId}
            onChange={(event) => setChannel('joinChannelId', event.target.value)}
            placeholder="Opcional"
          />
          <Input
            label="Canal del servidor"
            value={values.serverChannelId}
            onChange={(event) => setChannel('serverChannelId', event.target.value)}
            placeholder="Opcional"
          />
          <Input
            label="Canal de voz"
            value={values.voiceChannelId}
            onChange={(event) => setChannel('voiceChannelId', event.target.value)}
            placeholder="Opcional"
          />
        </div>
      </section>

      <section
        id="eventos"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <h2 className="mb-1 text-sm font-medium text-text-primary">Eventos</h2>
        <p className="mb-4 text-xs text-text-muted">
          {values.events.length} de {Object.keys(LOG_EVENTS).length} eventos activos.
        </p>

        <div className="space-y-4">
          {LOG_EVENT_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-text-muted">
                {group.title}
              </p>
              <div className="flex flex-wrap gap-2">
                {group.events.map((key) => {
                  const active = values.events.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleEvent(key)}
                      aria-pressed={active}
                      className={[
                        'rounded-md border px-2.5 py-1 text-xs transition-colors',
                        active
                          ? 'border-accent bg-accent-soft text-text-primary'
                          : 'border-border-strong text-text-secondary hover:border-text-muted',
                      ].join(' ')}
                    >
                      {LOG_EVENT_LABELS[key] ?? key}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {error && <Alert variant="danger">{error}</Alert>}
      {saved && <Alert variant="success">Configuración guardada.</Alert>}

      <div className="flex justify-end">
        <Button type="button" onClick={handleSave} loading={saving}>
          Guardar cambios
        </Button>
      </div>
    </div>
  );
}

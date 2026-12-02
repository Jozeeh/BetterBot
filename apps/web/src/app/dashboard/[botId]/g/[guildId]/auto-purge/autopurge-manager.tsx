'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Input, Select } from '@betterbot/ui';
import { saveAutopurge, removeAutopurge, type AutopurgeInput } from './actions';

export interface AutopurgeEntry extends AutopurgeInput {
  id: string;
}

const MESSAGE_TYPES = [
  { value: 'all', label: 'Todos los mensajes' },
  { value: 'humans', label: 'Solo de personas' },
  { value: 'bots', label: 'Solo de bots' },
  { value: 'links', label: 'Solo con enlaces' },
  { value: 'invites', label: 'Solo con invitaciones' },
  { value: 'attachments', label: 'Solo con adjuntos' },
];

export function AutopurgeManager({
  botId,
  guildDiscordId,
  entries,
}: {
  botId: string;
  guildDiscordId: string;
  entries: AutopurgeEntry[];
}) {
  const [items, setItems] = useState<AutopurgeEntry[]>(entries);
  const [channelId, setChannelId] = useState('');
  const [messageType, setMessageType] = useState('all');
  const [intervalS, setIntervalS] = useState(3600);
  const [keepLast, setKeepLast] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleAdd() {
    setSaving(true);
    setError(null);

    try {
      const result = await saveAutopurge(botId, guildDiscordId, {
        channelId: channelId.trim(),
        messageType,
        intervalS,
        keepLast,
        enabled: true,
      });

      if (!result.ok) {
        setError(result.error ?? 'No se pudo guardar la regla');
        return;
      }

      setItems((current) => {
        const filtered = current.filter(
          (item) => !(item.channelId === channelId && item.messageType === messageType),
        );
        return [
          ...filtered,
          {
            id: `${channelId}-${messageType}`,
            channelId: channelId.trim(),
            messageType,
            intervalS,
            keepLast,
            enabled: true,
          },
        ];
      });
      setChannelId('');
    } catch {
      setError('No se pudo guardar la regla');
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(entry: AutopurgeEntry) {
    await removeAutopurge(botId, guildDiscordId, entry.channelId, entry.messageType);
    setItems((current) => current.filter((item) => item.id !== entry.id));
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <h2 className="mb-4 text-sm font-medium text-text-primary">Añadir canal</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Identificador del canal"
            value={channelId}
            onChange={(event) => setChannelId(event.target.value)}
            placeholder="123456789012345678"
          />
          <Select
            label="Tipo de mensaje"
            value={messageType}
            onChange={(event) => setMessageType(event.target.value)}
          >
            {MESSAGE_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </Select>
          <Input
            label="Intervalo (segundos)"
            type="number"
            min={60}
            max={604800}
            value={intervalS}
            onChange={(event) => setIntervalS(Number(event.target.value))}
          />
          <Input
            label="Mensajes a conservar"
            type="number"
            min={0}
            max={1000}
            value={keepLast}
            onChange={(event) => setKeepLast(Number(event.target.value))}
          />
        </div>

        {error && (
          <div className="mt-4">
            <Alert variant="danger">{error}</Alert>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <Button type="button" onClick={handleAdd} loading={saving} disabled={!channelId.trim()}>
            Añadir regla
          </Button>
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-medium text-text-primary">Reglas activas</h2>
        {items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong px-4 py-8 text-center text-sm text-text-secondary">
            No hay canales configurados.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-raised">
            {items.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-text-primary">{entry.channelId}</p>
                  <p className="mt-0.5 text-xs text-text-secondary">
                    {MESSAGE_TYPES.find((type) => type.value === entry.messageType)?.label ??
                      entry.messageType}{' '}
                    · cada {Math.round(entry.intervalS / 60)} min
                    {entry.keepLast > 0 ? ` · conserva ${entry.keepLast}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge tone={entry.enabled ? 'success' : 'neutral'}>
                    {entry.enabled ? 'Activa' : 'Inactiva'}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => void handleRemove(entry)}
                    className="text-xs text-danger transition-opacity hover:opacity-80"
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

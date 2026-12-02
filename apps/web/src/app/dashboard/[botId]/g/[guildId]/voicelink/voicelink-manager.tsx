'use client';

import { useState } from 'react';
import { Alert, Button, Input } from '@betterbot/ui';
import { addVoiceLink, removeVoiceLink, removeBirthday, setBirthday } from './actions';

export interface VoiceLinkEntry {
  channelId: string;
  roleId: string;
}

export interface BirthdayEntry {
  userId: string;
  day: number;
  month: number;
}

export function VoiceBirthdayManager({
  botId,
  guildDiscordId,
  voiceLinks,
  birthdays,
}: {
  botId: string;
  guildDiscordId: string;
  voiceLinks: VoiceLinkEntry[];
  birthdays: BirthdayEntry[];
}) {
  const [links, setLinks] = useState(voiceLinks);
  const [items, setItems] = useState(birthdays);
  const [channelId, setChannelId] = useState('');
  const [roleId, setRoleId] = useState('');
  const [userId, setUserId] = useState('');
  const [day, setDay] = useState(1);
  const [month, setMonth] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleAddLink() {
    setBusy(true);
    setError(null);
    const result = await addVoiceLink(botId, guildDiscordId, { channelId, roleId });
    if (!result.ok) {
      setError(result.error ?? 'No se pudo guardar');
      setBusy(false);
      return;
    }
    setLinks((current) => [
      ...current.filter((entry) => entry.channelId !== channelId),
      { channelId, roleId },
    ]);
    setChannelId('');
    setRoleId('');
    setBusy(false);
  }

  async function handleAddBirthday() {
    setBusy(true);
    setError(null);
    const result = await setBirthday(botId, guildDiscordId, { userId, day, month });
    if (!result.ok) {
      setError(result.error ?? 'No se pudo guardar');
      setBusy(false);
      return;
    }
    setItems((current) => [
      ...current.filter((entry) => entry.userId !== userId),
      { userId, day, month },
    ]);
    setUserId('');
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <section
        id="voz"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <h2 className="mb-1 text-sm font-medium text-text-primary">Enlace de voz</h2>
        <p className="mb-4 text-xs text-text-muted">
          El rol se asigna al entrar en el canal de voz y se retira al salir.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Canal de voz"
            value={channelId}
            onChange={(event) => setChannelId(event.target.value)}
            placeholder="ID del canal"
          />
          <Input
            label="Rol"
            value={roleId}
            onChange={(event) => setRoleId(event.target.value)}
            placeholder="ID del rol"
          />
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            onClick={handleAddLink}
            loading={busy}
            disabled={!channelId.trim() || !roleId.trim()}
          >
            Añadir enlace
          </Button>
        </div>

        {links.length > 0 && (
          <ul className="mt-4 divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {links.map((entry) => (
              <li key={entry.channelId} className="flex items-center justify-between px-3 py-2.5">
                <span className="font-mono text-xs text-text-primary">
                  {entry.channelId} → {entry.roleId}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await removeVoiceLink(botId, guildDiscordId, entry.channelId);
                    setLinks((current) =>
                      current.filter((item) => item.channelId !== entry.channelId),
                    );
                  }}
                  className="text-xs text-danger hover:opacity-80"
                >
                  Eliminar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        id="cumpleanos"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <h2 className="mb-1 text-sm font-medium text-text-primary">Cumpleaños</h2>
        <p className="mb-4 text-xs text-text-muted">
          Se anuncia en el canal de bienvenidas el día indicado.
        </p>
        <div className="grid gap-4 sm:grid-cols-4">
          <Input
            label="Miembro"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            placeholder="ID del usuario"
            className="sm:col-span-2"
          />
          <Input
            label="Día"
            type="number"
            min={1}
            max={31}
            value={day}
            onChange={(event) => setDay(Number(event.target.value))}
          />
          <Input
            label="Mes"
            type="number"
            min={1}
            max={12}
            value={month}
            onChange={(event) => setMonth(Number(event.target.value))}
          />
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            onClick={handleAddBirthday}
            loading={busy}
            disabled={!userId.trim()}
          >
            Guardar cumpleaños
          </Button>
        </div>

        {items.length > 0 && (
          <ul className="mt-4 divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {items.map((entry) => (
              <li key={entry.userId} className="flex items-center justify-between px-3 py-2.5">
                <span className="text-xs text-text-primary">
                  {entry.userId} — {entry.day}/{entry.month}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await removeBirthday(botId, guildDiscordId, entry.userId);
                    setItems((current) => current.filter((item) => item.userId !== entry.userId));
                  }}
                  className="text-xs text-danger hover:opacity-80"
                >
                  Eliminar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error && <Alert variant="danger">{error}</Alert>}
    </div>
  );
}

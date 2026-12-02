'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Input, Select } from '@betterbot/ui';
import { createHighlight, createSticky, deleteHighlight, deleteSticky } from './actions';

export interface StickyEntry {
  id: string;
  channelId: string;
  content: string;
  durationS: number;
}

export interface HighlightEntry {
  id: string;
  userId: string;
  word: string;
  mode: string;
}

export function UtilitiesManager({
  botId,
  guildDiscordId,
  stickies,
  highlights,
}: {
  botId: string;
  guildDiscordId: string;
  stickies: StickyEntry[];
  highlights: HighlightEntry[];
}) {
  const [stickyItems, setStickyItems] = useState(stickies);
  const [highlightItems, setHighlightItems] = useState(highlights);
  const [channelId, setChannelId] = useState('');
  const [content, setContent] = useState('');
  const [durationHours, setDurationHours] = useState(24);
  const [userId, setUserId] = useState('');
  const [word, setWord] = useState('');
  const [mode, setMode] = useState('dm');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSticky() {
    setBusy(true);
    setError(null);
    const result = await createSticky(botId, guildDiscordId, {
      channelId,
      content,
      durationS: Math.max(300, durationHours * 3600),
    });
    if (!result.ok) {
      setError(result.error ?? 'No se pudo guardar');
      setBusy(false);
      return;
    }
    setStickyItems((current) => [
      ...current.filter((item) => item.channelId !== channelId),
      { id: `local-${Date.now()}`, channelId, content, durationS: durationHours * 3600 },
    ]);
    setChannelId('');
    setContent('');
    setBusy(false);
  }

  async function handleHighlight() {
    setBusy(true);
    setError(null);
    const result = await createHighlight(botId, guildDiscordId, { userId, word, mode });
    if (!result.ok) {
      setError(result.error ?? 'No se pudo guardar');
      setBusy(false);
      return;
    }
    setHighlightItems((current) => [...current, { id: `local-${Date.now()}`, userId, word, mode }]);
    setWord('');
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <section
        id="fijados"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <h2 className="mb-4 text-sm font-medium text-text-primary">Mensajes fijados</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Canal"
            value={channelId}
            onChange={(event) => setChannelId(event.target.value)}
            placeholder="ID del canal"
          />
          <Input
            label="Horas entre republicaciones"
            type="number"
            min={1}
            max={168}
            value={durationHours}
            onChange={(event) => setDurationHours(Number(event.target.value))}
          />
          <label className="flex flex-col gap-1.5 sm:col-span-3">
            <span className="text-sm font-medium text-text-primary">Contenido</span>
            <textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={2}
              className="rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
              placeholder="Lee las normas del canal"
            />
          </label>
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            onClick={handleSticky}
            loading={busy}
            disabled={!channelId.trim() || !content.trim()}
          >
            Guardar mensaje fijado
          </Button>
        </div>

        {stickyItems.length > 0 && (
          <ul className="mt-4 divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {stickyItems.map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-4 px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block font-mono text-xs text-text-primary">
                    {entry.channelId}
                  </span>
                  <span className="block truncate text-xs text-text-secondary">
                    {entry.content}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteSticky(botId, guildDiscordId, entry.channelId);
                    setStickyItems((current) => current.filter((item) => item.id !== entry.id));
                  }}
                  className="shrink-0 text-xs text-danger hover:opacity-80"
                >
                  Eliminar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        id="destacados"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <h2 className="mb-4 text-sm font-medium text-text-primary">Destacados</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Usuario"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            placeholder="ID del usuario"
          />
          <Input
            label="Palabra clave"
            value={word}
            onChange={(event) => setWord(event.target.value)}
            placeholder="anuncio"
          />
          <Select label="Aviso" value={mode} onChange={(event) => setMode(event.target.value)}>
            <option value="dm">Mensaje privado</option>
            <option value="channel">Aviso en el canal</option>
          </Select>
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            onClick={handleHighlight}
            loading={busy}
            disabled={!userId.trim() || !word.trim()}
          >
            Añadir destacado
          </Button>
        </div>

        {highlightItems.length > 0 && (
          <ul className="mt-4 divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {highlightItems.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block text-sm text-text-primary">{entry.word}</span>
                  <span className="text-[11px] text-text-muted">usuario {entry.userId}</span>
                </span>
                <div className="flex items-center gap-3">
                  <Badge>{entry.mode === 'dm' ? 'Privado' : 'Canal'}</Badge>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteHighlight(botId, guildDiscordId, entry.id);
                      setHighlightItems((current) =>
                        current.filter((item) => item.id !== entry.id),
                      );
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

      {error && <Alert variant="danger">{error}</Alert>}
    </div>
  );
}

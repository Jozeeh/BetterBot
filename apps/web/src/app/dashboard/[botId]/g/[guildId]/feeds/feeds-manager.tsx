'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Input, Select } from '@betterbot/ui';
import { createAutofeed, createFeed, deleteAutofeed, deleteFeed } from './actions';

export interface FeedEntry {
  id: string;
  name: string;
  roleId: string;
  channelId: string;
}

export interface AutofeedEntry {
  id: string;
  type: string;
  source: string;
  channelId: string;
}

export function FeedsManager({
  botId,
  guildDiscordId,
  feeds,
  autofeeds,
}: {
  botId: string;
  guildDiscordId: string;
  feeds: FeedEntry[];
  autofeeds: AutofeedEntry[];
}) {
  const [feedItems, setFeedItems] = useState(feeds);
  const [autoItems, setAutoItems] = useState(autofeeds);
  const [name, setName] = useState('');
  const [roleId, setRoleId] = useState('');
  const [channelId, setChannelId] = useState('');
  const [type, setType] = useState('rss');
  const [source, setSource] = useState('');
  const [template, setTemplate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleCreateFeed() {
    setBusy(true);
    setError(null);
    const result = await createFeed(botId, guildDiscordId, { name, roleId, channelId });
    if (!result.ok) {
      setError(result.error ?? 'No se pudo crear el feed');
      setBusy(false);
      return;
    }
    setFeedItems((current) => [
      ...current,
      { id: `local-${Date.now()}`, name: name.trim().toLowerCase(), roleId, channelId },
    ]);
    setName('');
    setBusy(false);
  }

  async function handleCreateAutofeed() {
    setBusy(true);
    setError(null);
    const result = await createAutofeed(botId, guildDiscordId, {
      type,
      source,
      channelId,
      template,
    });
    if (!result.ok) {
      setError(result.error ?? 'No se pudo crear la fuente');
      setBusy(false);
      return;
    }
    setAutoItems((current) => [
      ...current,
      { id: `local-${Date.now()}`, type, source: source.trim(), channelId },
    ]);
    setSource('');
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <section
        id="feeds-rol"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <h2 className="mb-4 text-sm font-medium text-text-primary">Feeds de rol</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Nombre"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="anuncios"
          />
          <Input
            label="Rol a mencionar"
            value={roleId}
            onChange={(event) => setRoleId(event.target.value)}
            placeholder="ID del rol"
          />
          <Input
            label="Canal"
            value={channelId}
            onChange={(event) => setChannelId(event.target.value)}
            placeholder="ID del canal"
          />
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            onClick={handleCreateFeed}
            loading={busy}
            disabled={!name.trim() || !roleId.trim() || !channelId.trim()}
          >
            Crear feed
          </Button>
        </div>

        {feedItems.length > 0 && (
          <ul className="mt-4 divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {feedItems.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block text-sm text-text-primary">{entry.name}</span>
                  <span className="text-[11px] text-text-muted">
                    canal {entry.channelId} · rol {entry.roleId}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteFeed(botId, guildDiscordId, entry.name);
                    setFeedItems((current) => current.filter((item) => item.id !== entry.id));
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
        id="fuentes"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <h2 className="mb-4 text-sm font-medium text-text-primary">Fuentes automáticas</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Tipo" value={type} onChange={(event) => setType(event.target.value)}>
            <option value="rss">RSS</option>
            <option value="reddit">Reddit</option>
            <option value="youtube">YouTube</option>
            <option value="twitch">Twitch</option>
          </Select>
          <Input
            label="Fuente"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            placeholder="https://ejemplo.com/feed"
          />
          <Input
            label="Canal"
            value={channelId}
            onChange={(event) => setChannelId(event.target.value)}
            placeholder="ID del canal"
          />
          <Input
            label="Plantilla del mensaje"
            value={template}
            onChange={(event) => setTemplate(event.target.value)}
            placeholder="{title} — {link}"
          />
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            onClick={handleCreateAutofeed}
            loading={busy}
            disabled={!source.trim() || !channelId.trim()}
          >
            Añadir fuente
          </Button>
        </div>

        {autoItems.length > 0 && (
          <ul className="mt-4 divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {autoItems.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block text-sm text-text-primary">{entry.source}</span>
                  <span className="text-[11px] text-text-muted">canal {entry.channelId}</span>
                </span>
                <div className="flex items-center gap-3">
                  <Badge>{entry.type}</Badge>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAutofeed(botId, guildDiscordId, entry.id);
                      setAutoItems((current) => current.filter((item) => item.id !== entry.id));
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

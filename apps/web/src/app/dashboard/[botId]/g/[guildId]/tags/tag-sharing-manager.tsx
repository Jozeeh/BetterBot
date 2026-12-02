'use client';

import { useState } from 'react';
import { Alert, Badge, Button } from '@betterbot/ui';
import { sharePath } from '@betterbot/core';
import { shareTag, unshareTag } from './share-actions';

export interface ShareRow {
  name: string;
  shared: boolean;
  publicId: string | null;
  nsfw: boolean;
}

export function TagSharingManager({
  botId,
  guildDiscordId,
  tags,
}: {
  botId: string;
  guildDiscordId: string;
  tags: ShareRow[];
}) {
  const [items, setItems] = useState(tags);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function handleShare(tag: ShareRow) {
    setBusy(tag.name);
    setError(null);

    try {
      const result = await shareTag(botId, guildDiscordId, tag.name);
      if (!result.ok) {
        setError(result.error ?? 'No se pudo compartir el tag');
        return;
      }

      setItems((current) =>
        current.map((entry) =>
          entry.name === tag.name
            ? { ...entry, shared: true, publicId: result.publicId ?? entry.publicId }
            : entry,
        ),
      );
    } catch {
      setError('No se pudo compartir el tag');
    } finally {
      setBusy(null);
    }
  }

  async function handleUnshare(tag: ShareRow) {
    setBusy(tag.name);
    setError(null);

    try {
      await unshareTag(botId, guildDiscordId, tag.name);
      setItems((current) =>
        current.map((entry) =>
          entry.name === tag.name ? { ...entry, shared: false, publicId: null } : entry,
        ),
      );
    } catch {
      setError('No se pudo dejar de compartir el tag');
    } finally {
      setBusy(null);
    }
  }

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <section
      id="compartir"
      className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
    >
      <h2 className="mb-1 text-sm font-medium text-text-primary">Compartir tags</h2>
      <p className="mb-4 text-xs text-text-muted">
        Un tag compartido se puede abrir en una página pública sin iniciar sesión.
      </p>

      {error && (
        <div className="mb-4">
          <Alert variant="danger">{error}</Alert>
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-xs text-text-secondary">No hay tags para compartir.</p>
      ) : (
        <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {items.map((tag) => (
            <li key={tag.name} className="flex items-center justify-between gap-4 px-3 py-2.5">
              <div className="min-w-0">
                <p className="font-mono text-xs text-text-primary">{tag.name}</p>
                {tag.shared && tag.publicId ? (
                  <a
                    href={sharePath(tag.publicId)}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="block truncate text-[11px] text-accent hover:underline"
                  >
                    {baseUrl}
                    {sharePath(tag.publicId)}
                  </a>
                ) : (
                  <p className="text-[11px] text-text-muted">Sin enlace público</p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-3">
                {tag.nsfw && <Badge tone="danger">NSFW</Badge>}
                <Badge tone={tag.shared ? 'success' : 'neutral'}>
                  {tag.shared ? 'Compartido' : 'Privado'}
                </Badge>
                {tag.shared ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleUnshare(tag)}
                    loading={busy === tag.name}
                  >
                    Dejar de compartir
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleShare(tag)}
                    loading={busy === tag.name}
                    disabled={tag.nsfw}
                  >
                    Compartir
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

'use client';

import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Input } from '@betterbot/ui';
import {
  countEmbedCharacters,
  parseEmbedJson,
  toColorHex,
  toDiscordEmbed,
  validateEmbed,
  type EmbedDraft,
  type EmbedField,
} from '@betterbot/discord';
import { deleteEmbed, saveEmbed, toggleEmbedHidden } from './actions';

export interface SavedEmbed {
  id: string;
  channelId: string;
  hidden: boolean;
  /** El bot ya envió el embed a su canal. */
  published: boolean;
  preview: string;
  createdAt: string;
}

type Tab = 'builder' | 'json';

const EMPTY_DRAFT: EmbedDraft = {
  title: '',
  description: '',
  color: '5865f2',
  author: null,
  footer: null,
  thumbnail: null,
  image: null,
  fields: [],
};

export function EmbedsManager({
  botId,
  guildDiscordId,
  saved,
}: {
  botId: string;
  guildDiscordId: string;
  saved: SavedEmbed[];
}) {
  const [tab, setTab] = useState<Tab>('builder');
  const [draft, setDraft] = useState<EmbedDraft>(EMPTY_DRAFT);
  const [raw, setRaw] = useState(() => JSON.stringify(toDiscordEmbed(EMPTY_DRAFT), null, 2));
  const [channelId, setChannelId] = useState('');
  const [items, setItems] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  const validation = useMemo(() => validateEmbed(draft), [draft]);
  const characters = useMemo(() => countEmbedCharacters(draft), [draft]);

  function update<K extends keyof EmbedDraft>(key: K, value: EmbedDraft[K]) {
    setDraft((current) => {
      const next = { ...current, [key]: value };
      setRaw(JSON.stringify(toDiscordEmbed(next), null, 2));
      return next;
    });
  }

  function updateField(index: number, patch: Partial<EmbedField>) {
    setDraft((current) => {
      const fields = (current.fields ?? []).map((field, position) =>
        position === index ? { ...field, ...patch } : field,
      );
      const next = { ...current, fields };
      setRaw(JSON.stringify(toDiscordEmbed(next), null, 2));
      return next;
    });
  }

  function applyJson(value: string) {
    setRaw(value);
    const parsed = parseEmbedJson(value);
    if (parsed.ok && parsed.draft) {
      setDraft(parsed.draft);
      setError(null);
      setIssues([]);
      return;
    }
    setError('El JSON no es válido');
    setIssues(parsed.errors);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setIssues([]);
    setSavedOk(false);

    try {
      const result = await saveEmbed(botId, guildDiscordId, {
        channelId: channelId.trim(),
        raw: JSON.stringify(toDiscordEmbed(draft)),
      });

      if (!result.ok) {
        setError(result.error ?? 'No se pudo guardar');
        setIssues(result.issues ?? []);
        return;
      }

      setItems((current) => [
        {
          id: result.id ?? `local-${Date.now()}`,
          channelId: channelId.trim(),
          hidden: false,
          published: false,
          preview: draft.title || draft.description || '(sin texto)',
          createdAt: new Date().toISOString(),
        },
        ...current,
      ]);
      setSavedOk(true);
    } catch {
      setError('No se pudo guardar el embed');
    } finally {
      setSaving(false);
    }
  }

  const color = toColorHex(
    typeof draft.color === 'string'
      ? Number.parseInt(draft.color.replace('#', ''), 16) || 0
      : ((draft.color as number) ?? 0),
  );

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <div className="mb-4 flex items-center justify-between gap-4">
          <div className="flex gap-2">
            {(['builder', 'json'] as Tab[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                aria-pressed={tab === value}
                className={[
                  'rounded-md border px-3 py-1.5 text-xs transition-colors',
                  tab === value
                    ? 'border-accent bg-accent-soft text-text-primary'
                    : 'border-border-strong text-text-secondary hover:border-text-muted',
                ].join(' ')}
              >
                {value === 'builder' ? 'Constructor' : 'JSON crudo'}
              </button>
            ))}
          </div>
          <span className="text-xs text-text-muted">{characters} / 6000 caracteres</span>
        </div>

        <Input
          label="Canal de destino"
          value={channelId}
          onChange={(event) => setChannelId(event.target.value)}
          placeholder="123456789012345678"
        />

        {tab === 'builder' ? (
          <div className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Título"
                value={draft.title ?? ''}
                onChange={(event) => update('title', event.target.value)}
                placeholder="Título del embed"
              />
              <Input
                label="Color"
                value={String(draft.color ?? '')}
                onChange={(event) => update('color', event.target.value)}
                placeholder="5865f2"
              />
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-text-primary">Descripción</span>
              <textarea
                value={draft.description ?? ''}
                onChange={(event) => update('description', event.target.value)}
                rows={4}
                className="rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Imagen (URL)"
                value={draft.image ?? ''}
                onChange={(event) => update('image', event.target.value)}
                placeholder="https://ejemplo.com/imagen.png"
              />
              <Input
                label="Miniatura (URL)"
                value={draft.thumbnail ?? ''}
                onChange={(event) => update('thumbnail', event.target.value)}
                placeholder="https://ejemplo.com/miniatura.png"
              />
              <Input
                label="Autor"
                value={draft.author?.name ?? ''}
                onChange={(event) =>
                  update('author', event.target.value ? { name: event.target.value } : null)
                }
              />
              <Input
                label="Pie de página"
                value={draft.footer?.text ?? ''}
                onChange={(event) =>
                  update('footer', event.target.value ? { text: event.target.value } : null)
                }
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-text-secondary">Campos</span>
                <button
                  type="button"
                  onClick={() =>
                    update('fields', [...(draft.fields ?? []), { name: '', value: '' }])
                  }
                  className="text-xs text-accent hover:underline"
                >
                  Añadir campo
                </button>
              </div>

              <ul className="space-y-2">
                {(draft.fields ?? []).map((field, index) => (
                  <li key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
                    <Input
                      aria-label="Nombre del campo"
                      value={field.name}
                      onChange={(event) => updateField(index, { name: event.target.value })}
                      placeholder="Nombre"
                    />
                    <Input
                      aria-label="Valor del campo"
                      value={field.value}
                      onChange={(event) => updateField(index, { value: event.target.value })}
                      placeholder="Valor"
                    />
                    <label className="flex items-center gap-1 text-xs text-text-secondary">
                      <input
                        type="checkbox"
                        checked={field.inline ?? false}
                        onChange={(event) => updateField(index, { inline: event.target.checked })}
                        className="size-3.5 rounded border-border-strong"
                      />
                      Línea
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        update(
                          'fields',
                          (draft.fields ?? []).filter((_, position) => position !== index),
                        )
                      }
                      className="text-xs text-danger hover:opacity-80"
                    >
                      Quitar
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <label className="mt-4 flex flex-col gap-1.5">
            <span className="text-sm font-medium text-text-primary">JSON del embed</span>
            <textarea
              value={raw}
              onChange={(event) => applyJson(event.target.value)}
              rows={14}
              spellCheck={false}
              className="rounded-md border border-border-strong bg-surface px-3 py-2 font-mono text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </label>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-md border border-border-subtle p-3">
            <p className="mb-2 text-xs font-medium text-text-secondary">Vista previa</p>
            <div
              className="rounded border-l-4 bg-[#2b2d31] p-3"
              style={{ borderLeftColor: color ?? '#5865f2' }}
            >
              {draft.author?.name && (
                <p className="text-xs font-medium text-text-primary">{draft.author.name}</p>
              )}
              {draft.title && (
                <p className="mt-1 text-sm font-semibold text-[#00a8fc]">{draft.title}</p>
              )}
              {draft.description && (
                <p className="mt-1 whitespace-pre-wrap break-words text-xs text-text-secondary">
                  {draft.description}
                </p>
              )}
              {(draft.fields ?? []).length > 0 && (
                <div className="mt-2 space-y-1">
                  {(draft.fields ?? []).map((field, index) => (
                    <p key={index} className="text-xs">
                      <span className="font-medium text-text-primary">{field.name}</span>
                      {field.value && (
                        <span className="block text-text-secondary">{field.value}</span>
                      )}
                    </p>
                  ))}
                </div>
              )}
              {draft.image && (
                <p className="mt-2 truncate text-[11px] text-text-muted">Imagen: {draft.image}</p>
              )}
              {draft.footer?.text && (
                <p className="mt-2 text-[11px] text-text-muted">{draft.footer.text}</p>
              )}
            </div>
          </div>

          <div className="rounded-md border border-border-subtle p-3">
            <p className="mb-2 text-xs font-medium text-text-secondary">Validación</p>
            {validation.ok ? (
              <p className="text-xs text-success">Dentro de los límites de Discord</p>
            ) : (
              <ul className="space-y-1 text-xs text-danger">
                {validation.issues.map((issue) => (
                  <li key={`${issue.path}-${issue.message}`}>
                    {issue.path}: {issue.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {error && (
          <div className="mt-4">
            <Alert variant="danger">
              <p>{error}</p>
              {issues.length > 0 && (
                <ul className="mt-1 list-inside list-disc">
                  {issues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              )}
            </Alert>
          </div>
        )}
        {savedOk && (
          <div className="mt-4">
            <Alert variant="success">
              Embed guardado. El bot lo publicará en el canal en menos de un minuto.
            </Alert>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            onClick={handleSave}
            loading={saving}
            disabled={!channelId.trim() || !validation.ok}
          >
            Guardar embed
          </Button>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium text-text-primary">
          Embeds guardados ({items.length})
        </h2>
        {items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong px-4 py-8 text-center text-sm text-text-secondary">
            No hay embeds guardados.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-raised">
            {items.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm text-text-primary">{entry.preview}</p>
                  <p className="mt-0.5 font-mono text-xs text-text-muted">
                    canal {entry.channelId}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge tone={entry.published ? 'success' : 'neutral'}>
                    {entry.published
                      ? 'Publicado'
                      : entry.hidden
                        ? 'Retenido'
                        : 'Pendiente de publicar'}
                  </Badge>
                  {!entry.published && (
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleEmbedHidden(botId, guildDiscordId, entry.id, !entry.hidden);
                        setItems((current) =>
                          current.map((item) =>
                            item.id === entry.id ? { ...item, hidden: !item.hidden } : item,
                          ),
                        );
                      }}
                      className="text-xs text-accent hover:underline"
                    >
                      {entry.hidden ? 'Publicar' : 'Retener'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteEmbed(botId, guildDiscordId, entry.id);
                      setItems((current) => current.filter((item) => item.id !== entry.id));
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
    </div>
  );
}

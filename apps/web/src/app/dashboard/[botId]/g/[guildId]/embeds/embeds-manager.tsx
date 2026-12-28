'use client';

import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Input } from '@betterbot/ui';
import {
  countEmbedCharacters,
  messageUrl,
  parseEmbedJson,
  toColorHex,
  toDiscordEmbed,
  validateEmbed,
  type EmbedDraft,
  type EmbedField,
} from '@betterbot/discord';
import {
  deleteEmbed,
  listEmbedChannels,
  loadEmbedMessage,
  saveEmbedTemplate,
  sendEmbedTemplate,
  updateEmbedMessage,
} from './actions';
import { ChannelPicker, channelLabel, type ChannelOptions } from './channel-picker';

/** Plantilla guardada. Se puede enviar cualquier número de veces. */
export interface EmbedTemplate {
  id: string;
  /** Embed en el formato de la API de Discord. */
  embed: Record<string, unknown>;
  /** Canal y mensaje del último envío, para enlazarlo desde la lista. */
  lastChannelId: string | null;
  lastMessageId: string | null;
  updatedAt: string;
}

type Tab = 'builder' | 'json';

/** Qué se está editando: una plantilla nueva, una guardada o un mensaje enviado. */
type EditorTarget =
  | { kind: 'new' }
  | { kind: 'template'; id: string }
  | { kind: 'message'; channelId: string; messageId: string; url: string };

interface Notice {
  text: string;
  url?: string;
}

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

function draftFromEmbed(embed: Record<string, unknown>): EmbedDraft {
  return parseEmbedJson(JSON.stringify(embed)).draft ?? EMPTY_DRAFT;
}

function templatePreview(embed: Record<string, unknown>): string {
  const text = [embed.title, embed.description].find(
    (value): value is string => typeof value === 'string' && value.trim() !== '',
  );
  return text ?? '(sin texto)';
}

export function EmbedsManager({
  botId,
  guildDiscordId,
  templates,
  initialChannels,
  moduleEnabled,
}: {
  botId: string;
  guildDiscordId: string;
  templates: EmbedTemplate[];
  initialChannels: ChannelOptions;
  moduleEnabled: boolean;
}) {
  const [channels, setChannels] = useState<ChannelOptions>(initialChannels);
  const [refreshing, setRefreshing] = useState(false);

  const [tab, setTab] = useState<Tab>('builder');
  const [draft, setDraft] = useState<EmbedDraft>(EMPTY_DRAFT);
  const [raw, setRaw] = useState(() => JSON.stringify(toDiscordEmbed(EMPTY_DRAFT), null, 2));
  const [target, setTarget] = useState<EditorTarget>({ kind: 'new' });
  const [items, setItems] = useState(templates);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState<'save' | 'save-new' | 'update' | null>(null);

  const [reference, setReference] = useState('');
  const [referenceChannel, setReferenceChannel] = useState('');
  const [loadingMessage, setLoadingMessage] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const validation = useMemo(() => validateEmbed(draft), [draft]);
  const characters = useMemo(() => countEmbedCharacters(draft), [draft]);

  function resetFeedback() {
    setError(null);
    setIssues([]);
    setNotice(null);
  }

  function loadIntoEditor(next: EmbedDraft, nextTarget: EditorTarget) {
    setDraft(next);
    setRaw(JSON.stringify(toDiscordEmbed(next), null, 2));
    setTarget(nextTarget);
    resetFeedback();
  }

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

  async function refreshChannels() {
    setRefreshing(true);
    try {
      const result = await listEmbedChannels(botId, guildDiscordId, true);
      setChannels(
        result.ok
          ? { channels: result.channels ?? [], error: null }
          : {
              channels: [],
              error: `${result.error ?? 'No se pudo cargar la lista de canales'}. Puedes escribir el ID del canal a mano.`,
            },
      );
    } catch {
      setChannels((current) => ({ ...current, error: 'No se pudo cargar la lista de canales.' }));
    } finally {
      setRefreshing(false);
    }
  }

  async function handleLoadMessage() {
    setLoadingMessage(true);
    setLoadError(null);
    try {
      const result = await loadEmbedMessage(botId, guildDiscordId, {
        reference,
        channelHint: referenceChannel || null,
      });
      if (!result.ok || !result.draft || !result.channelId || !result.messageId) {
        setLoadError(result.error ?? 'No se pudo cargar el mensaje');
        return;
      }
      setReferenceChannel(result.channelId);
      loadIntoEditor(result.draft, {
        kind: 'message',
        channelId: result.channelId,
        messageId: result.messageId,
        url: result.url ?? messageUrl(guildDiscordId, result.channelId, result.messageId),
      });
      setTab('builder');
    } catch {
      setLoadError('No se pudo cargar el mensaje');
    } finally {
      setLoadingMessage(false);
    }
  }

  async function handleSaveTemplate(asNew: boolean) {
    setBusy(asNew ? 'save-new' : 'save');
    resetFeedback();

    const id = target.kind === 'template' && !asNew ? target.id : null;
    const source = target.kind === 'message' ? target : null;

    try {
      const result = await saveEmbedTemplate(botId, guildDiscordId, {
        id,
        raw: JSON.stringify(toDiscordEmbed(draft)),
        channelId: source?.channelId ?? null,
        messageId: source?.messageId ?? null,
      });

      if (!result.ok || !result.id || !result.embed) {
        setError(result.error ?? 'No se pudo guardar la plantilla');
        setIssues(result.issues ?? []);
        return;
      }

      const savedId = result.id;
      const embed = result.embed;
      const now = new Date().toISOString();

      if (id) {
        setItems((current) =>
          current.map((item) => (item.id === id ? { ...item, embed, updatedAt: now } : item)),
        );
        setNotice({ text: 'Plantilla actualizada.' });
      } else {
        setItems((current) => [
          {
            id: savedId,
            embed,
            lastChannelId: source?.channelId ?? null,
            lastMessageId: source?.messageId ?? null,
            updatedAt: now,
          },
          ...current,
        ]);
        setNotice({
          text: 'Plantilla guardada en la lista. Envíala desde la lista cuando quieras.',
        });
        // Al editar un mensaje se sigue editando ese mensaje; si no, los
        // siguientes guardados actualizan la plantilla recién creada.
        if (!source) {
          setTarget({ kind: 'template', id: savedId });
        }
      }
    } catch {
      setError('No se pudo guardar la plantilla');
    } finally {
      setBusy(null);
    }
  }

  async function handleUpdateMessage() {
    if (target.kind !== 'message') return;
    setBusy('update');
    resetFeedback();

    try {
      const result = await updateEmbedMessage(botId, guildDiscordId, {
        channelId: target.channelId,
        messageId: target.messageId,
        raw: JSON.stringify(toDiscordEmbed(draft)),
      });
      if (!result.ok) {
        setError(result.error ?? 'No se pudo actualizar el mensaje');
        setIssues(result.issues ?? []);
        return;
      }
      setNotice({ text: 'Mensaje actualizado en Discord.', url: result.url ?? target.url });
    } catch {
      setError('No se pudo actualizar el mensaje');
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete(id: string) {
    await deleteEmbed(botId, guildDiscordId, id);
    setItems((current) => current.filter((item) => item.id !== id));
    if (target.kind === 'template' && target.id === id) {
      setTarget({ kind: 'new' });
    }
  }

  const color = toColorHex(
    typeof draft.color === 'string'
      ? Number.parseInt(draft.color.replace('#', ''), 16) || 0
      : ((draft.color as number) ?? 0),
  );

  const editingTemplate =
    target.kind === 'template' ? items.find((item) => item.id === target.id) : undefined;

  return (
    <div className="space-y-6">
      {!moduleEnabled && (
        <Alert variant="warning">
          Con el módulo desactivado puedes preparar plantillas, pero no enviarlas ni editar
          mensajes.
        </Alert>
      )}

      <section className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <h2 className="text-sm font-medium text-text-primary">Editar un mensaje enviado</h2>
        <p className="mt-1 text-xs text-text-secondary">
          En Discord, haz clic derecho en un mensaje del bot y copia su ID o su enlace. Si eliges el
          canal, la búsqueda es inmediata; si no, se busca en todos los canales de texto.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
          <Input
            label="ID o enlace del mensaje"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="123456789012345678"
          />
          <ChannelPicker
            options={channels}
            value={referenceChannel}
            onChange={setReferenceChannel}
            label="Canal del mensaje"
            emptyLabel="Buscar en todos los canales"
          />
          <div className="sm:pt-7">
            <Button
              type="button"
              variant="secondary"
              onClick={handleLoadMessage}
              loading={loadingMessage}
              disabled={!reference.trim()}
            >
              Cargar
            </Button>
          </div>
        </div>
        {loadError && (
          <div className="mt-4">
            <Alert variant="danger">{loadError}</Alert>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-text-primary">
              {target.kind === 'new'
                ? 'Nueva plantilla'
                : target.kind === 'template'
                  ? `Editando la plantilla «${templatePreview(editingTemplate?.embed ?? {})}»`
                  : `Editando un mensaje enviado en ${channelLabel(channels.channels, target.channelId)}`}
            </h2>
            {target.kind === 'message' && (
              <a
                href={target.url}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-accent hover:underline"
              >
                Ver el mensaje en Discord
              </a>
            )}
          </div>
          {target.kind !== 'new' && (
            <button
              type="button"
              onClick={() => loadIntoEditor(EMPTY_DRAFT, { kind: 'new' })}
              className="text-xs text-text-secondary hover:text-text-primary hover:underline"
            >
              {target.kind === 'message' ? 'Cancelar la edición' : 'Empezar una plantilla nueva'}
            </button>
          )}
        </div>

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

        {tab === 'builder' ? (
          <div className="space-y-4">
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
                  update(
                    'author',
                    event.target.value
                      ? { name: event.target.value, iconUrl: draft.author?.iconUrl ?? null }
                      : null,
                  )
                }
              />
              <Input
                label="Pie de página"
                value={draft.footer?.text ?? ''}
                onChange={(event) =>
                  update(
                    'footer',
                    event.target.value
                      ? { text: event.target.value, iconUrl: draft.footer?.iconUrl ?? null }
                      : null,
                  )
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
          <label className="flex flex-col gap-1.5">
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
              className="rounded border border-l-4 border-border-subtle bg-surface p-3"
              style={{ borderLeftColor: color ?? '#5865f2' }}
            >
              {draft.author?.name && (
                <p className="text-xs font-medium text-text-primary">{draft.author.name}</p>
              )}
              {draft.title && (
                <p className="mt-1 text-sm font-semibold text-accent">{draft.title}</p>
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
        {notice && (
          <div className="mt-4">
            <Alert variant="success">
              {notice.text}{' '}
              {notice.url && (
                <a href={notice.url} target="_blank" rel="noreferrer" className="underline">
                  Ver el mensaje
                </a>
              )}
            </Alert>
          </div>
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {target.kind === 'message' ? (
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={() => handleSaveTemplate(true)}
                loading={busy === 'save-new'}
                disabled={busy !== null || !validation.ok}
              >
                Guardar como plantilla nueva
              </Button>
              <Button
                type="button"
                onClick={handleUpdateMessage}
                loading={busy === 'update'}
                disabled={busy !== null || !validation.ok || !moduleEnabled}
                title={moduleEnabled ? undefined : 'El módulo de embeds está desactivado'}
              >
                Actualizar mensaje
              </Button>
            </>
          ) : (
            <>
              {target.kind === 'template' && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => handleSaveTemplate(true)}
                  loading={busy === 'save-new'}
                  disabled={busy !== null || !validation.ok}
                >
                  Guardar como nueva
                </Button>
              )}
              <Button
                type="button"
                onClick={() => handleSaveTemplate(false)}
                loading={busy === 'save'}
                disabled={busy !== null || !validation.ok}
              >
                {target.kind === 'template' ? 'Guardar cambios' : 'Guardar plantilla'}
              </Button>
            </>
          )}
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 className="text-sm font-medium text-text-primary">Plantillas ({items.length})</h2>
          <button
            type="button"
            onClick={refreshChannels}
            disabled={refreshing}
            className="text-xs text-accent hover:underline disabled:opacity-60"
          >
            {refreshing ? 'Actualizando canales…' : 'Actualizar lista de canales'}
          </button>
        </div>
        {channels.error && (
          <div className="mb-3">
            <Alert variant="warning">{channels.error}</Alert>
          </div>
        )}
        {items.length === 0 ? (
          <p className="rounded-lg border border-border-strong px-4 py-8 text-center text-sm text-text-secondary">
            No hay plantillas guardadas.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-raised">
            {items.map((item) => (
              <TemplateRow
                key={item.id}
                botId={botId}
                guildDiscordId={guildDiscordId}
                template={item}
                channels={channels}
                moduleEnabled={moduleEnabled}
                editing={target.kind === 'template' && target.id === item.id}
                onEdit={() =>
                  loadIntoEditor(draftFromEmbed(item.embed), { kind: 'template', id: item.id })
                }
                onDelete={() => handleDelete(item.id)}
                onSent={(channelId, messageId) =>
                  setItems((current) =>
                    current.map((entry) =>
                      entry.id === item.id
                        ? { ...entry, lastChannelId: channelId, lastMessageId: messageId }
                        : entry,
                    ),
                  )
                }
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function TemplateRow({
  botId,
  guildDiscordId,
  template,
  channels,
  moduleEnabled,
  editing,
  onEdit,
  onDelete,
  onSent,
}: {
  botId: string;
  guildDiscordId: string;
  template: EmbedTemplate;
  channels: ChannelOptions;
  moduleEnabled: boolean;
  editing: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onSent: (channelId: string, messageId: string) => void;
}) {
  const [channelId, setChannelId] = useState(template.lastChannelId ?? '');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<
    { ok: true; url: string; channelId: string } | { ok: false; error: string } | null
  >(null);

  async function send() {
    setSending(true);
    setResult(null);
    try {
      const response = await sendEmbedTemplate(botId, guildDiscordId, {
        templateId: template.id,
        channelId,
      });
      if (!response.ok || !response.url || !response.messageId || !response.channelId) {
        setResult({ ok: false, error: response.error ?? 'No se pudo enviar el embed' });
        return;
      }
      setResult({ ok: true, url: response.url, channelId: response.channelId });
      onSent(response.channelId, response.messageId);
    } catch {
      setResult({ ok: false, error: 'No se pudo enviar el embed' });
    } finally {
      setSending(false);
    }
  }

  return (
    <li className="space-y-3 px-4 py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-sm text-text-primary">{templatePreview(template.embed)}</p>
          <p className="mt-0.5 text-xs text-text-muted">
            {template.lastChannelId && template.lastMessageId ? (
              <>
                Último envío en {channelLabel(channels.channels, template.lastChannelId)} ·{' '}
                <a
                  href={messageUrl(guildDiscordId, template.lastChannelId, template.lastMessageId)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent hover:underline"
                >
                  ver mensaje
                </a>
              </>
            ) : (
              'Sin envíos todavía'
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {editing && <Badge tone="neutral">En edición</Badge>}
          <button type="button" onClick={onEdit} className="text-xs text-accent hover:underline">
            Editar
          </button>
          <button type="button" onClick={onDelete} className="text-xs text-danger hover:opacity-80">
            Eliminar
          </button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-start">
        <ChannelPicker
          options={channels}
          value={channelId}
          onChange={setChannelId}
          disabled={!moduleEnabled}
        />
        <Button
          type="button"
          size="sm"
          onClick={send}
          loading={sending}
          disabled={sending || !channelId || !moduleEnabled}
          title={moduleEnabled ? undefined : 'El módulo de embeds está desactivado'}
          className="sm:mt-1"
        >
          Enviar
        </Button>
      </div>

      {result?.ok === true && (
        <Alert variant="success">
          Enviado a {channelLabel(channels.channels, result.channelId)}.{' '}
          <a href={result.url} target="_blank" rel="noreferrer" className="underline">
            Ver el mensaje
          </a>{' '}
          ·{' '}
          <button
            type="button"
            onClick={send}
            disabled={sending || !moduleEnabled}
            className="underline disabled:opacity-60"
          >
            Enviar otra vez
          </button>
        </Alert>
      )}
      {result?.ok === false && <Alert variant="danger">{result.error}</Alert>}
    </li>
  );
}

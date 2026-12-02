'use client';

import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Input, Select } from '@betterbot/ui';
import { parse, runTag, createContext } from '@betterbot/tagscript';
import { saveTag, deleteTag, saveTrigger, deleteTrigger, type TagInput } from './actions';

export interface TagEntry {
  id: string;
  name: string;
  content: string;
  uses: number;
  modOnly: boolean;
  nsfw: boolean;
}

export interface TriggerEntry {
  id: string;
  pattern: string;
  type: string;
  response: string;
  channelId: string | null;
}

const TAG_BLOCKS = [
  '{args}',
  '{user}',
  '{mention}',
  '{server}',
  '{server(members)}',
  '{channel}',
  '{upper:}',
  '{replace(a|b):}',
  '{if():}{else:}',
  '{math:}',
  '{random:a ~ b}',
  '{range(1|5)}',
  '{react:⭐}',
  '{send:}',
  '{delete}',
];

export function TagsManager({
  botId,
  guildDiscordId,
  tags,
  triggers,
}: {
  botId: string;
  guildDiscordId: string;
  tags: TagEntry[];
  triggers: TriggerEntry[];
}) {
  const [tagItems, setTagItems] = useState(tags);
  const [triggerItems, setTriggerItems] = useState(triggers);
  const [draft, setDraft] = useState<TagInput>({
    name: '',
    content: '',
    modOnly: false,
    nsfw: false,
  });
  const [triggerDraft, setTriggerDraft] = useState({
    pattern: '',
    type: 'strict',
    response: '',
    channelId: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const parsed = useMemo(() => parse(draft.content), [draft.content]);
  const preview = useMemo(
    () =>
      runTag(
        draft.content,
        createContext({
          args: 'ejemplo',
          userName: 'Usuario',
          serverName: 'Servidor',
          memberCount: 42,
          userId: '123456789',
        }),
      ).output,
    [draft.content],
  );

  async function handleSaveTag() {
    setBusy(true);
    setError(null);
    setIssues([]);
    setSaved(false);
    try {
      const result = await saveTag(botId, guildDiscordId, draft);
      if (!result.ok) {
        setError(result.error ?? 'No se pudo guardar');
        setIssues(result.issues ?? []);
        return;
      }
      setTagItems((current) => {
        const name = draft.name.trim().toLowerCase().replace(/\s+/g, '-');
        const filtered = current.filter((entry) => entry.name !== name);
        return [
          ...filtered,
          {
            id: `local-${Date.now()}`,
            name,
            content: draft.content,
            uses: 0,
            modOnly: draft.modOnly,
            nsfw: draft.nsfw,
          },
        ];
      });
      setSaved(true);
    } catch {
      setError('No se pudo guardar el tag');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTrigger() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const result = await saveTrigger(botId, guildDiscordId, triggerDraft);
      if (!result.ok) {
        setError(result.error ?? 'No se pudo guardar');
        return;
      }
      setTriggerItems((current) => [
        ...current,
        { id: `local-${Date.now()}`, ...triggerDraft, channelId: triggerDraft.channelId || null },
      ]);
      setTriggerDraft({ pattern: '', type: 'strict', response: '', channelId: '' });
      setSaved(true);
    } catch {
      setError('No se pudo guardar el trigger');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section
        id="editor"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <h2 className="mb-4 text-sm font-medium text-text-primary">Editor de tags</h2>

        <div className="grid gap-4">
          <Input
            label="Nombre"
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            placeholder="reglas"
          />

          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-text-primary">Contenido (TagScript)</span>
            <textarea
              value={draft.content}
              onChange={(event) => setDraft({ ...draft, content: event.target.value })}
              rows={6}
              spellCheck={false}
              className="rounded-md border border-border-strong bg-surface px-3 py-2 font-mono text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
              placeholder="{upper:hola} {user}"
            />
          </label>

          <div className="flex flex-wrap gap-1.5">
            {TAG_BLOCKS.map((block) => (
              <button
                key={block}
                type="button"
                onClick={() => setDraft({ ...draft, content: `${draft.content}${block}` })}
                className="rounded border border-border-strong px-2 py-0.5 font-mono text-[11px] text-text-secondary transition-colors hover:border-text-muted"
              >
                {block}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-3 text-sm text-text-secondary">
              <input
                type="checkbox"
                checked={draft.modOnly}
                onChange={(event) => setDraft({ ...draft, modOnly: event.target.checked })}
                className="size-4 rounded border-border-strong"
              />
              Solo moderadores
            </label>
            <label className="flex items-center gap-3 text-sm text-text-secondary">
              <input
                type="checkbox"
                checked={draft.nsfw}
                onChange={(event) => setDraft({ ...draft, nsfw: event.target.checked })}
                className="size-4 rounded border-border-strong"
              />
              Solo canales NSFW
            </label>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-border-subtle p-3">
            <p className="mb-1 text-xs font-medium text-text-secondary">Vista previa</p>
            <p className="whitespace-pre-wrap break-words text-xs text-text-primary">
              {preview || 'Sin salida'}
            </p>
          </div>
          <div className="rounded-md border border-border-subtle p-3">
            <p className="mb-1 text-xs font-medium text-text-secondary">Validación</p>
            {parsed.issues.length === 0 ? (
              <p className="text-xs text-success">Sintaxis correcta</p>
            ) : (
              <ul className="space-y-0.5 text-xs text-danger">
                {parsed.issues.map((issue, index) => (
                  <li key={index}>
                    {issue.message} (posición {issue.position})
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
        {saved && (
          <div className="mt-4">
            <Alert variant="success">Guardado.</Alert>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            onClick={handleSaveTag}
            loading={busy}
            disabled={!draft.name.trim()}
          >
            Guardar tag
          </Button>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium text-text-primary">Tags ({tagItems.length})</h2>
        {tagItems.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-sm text-text-secondary">
            No hay tags creados.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-raised">
            {tagItems.map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-mono text-sm text-text-primary">{entry.name}</p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-text-muted">
                    {entry.content}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge>{entry.uses} usos</Badge>
                  {entry.modOnly && <Badge tone="warning">Mod</Badge>}
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteTag(botId, guildDiscordId, entry.name);
                      setTagItems((current) => current.filter((item) => item.id !== entry.id));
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

      <section
        id="triggers"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <h2 className="mb-4 text-sm font-medium text-text-primary">Triggers</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Patrón"
            value={triggerDraft.pattern}
            onChange={(event) => setTriggerDraft({ ...triggerDraft, pattern: event.target.value })}
            placeholder="hola bot"
          />
          <Select
            label="Tipo"
            value={triggerDraft.type}
            onChange={(event) => setTriggerDraft({ ...triggerDraft, type: event.target.value })}
          >
            <option value="strict">Contiene</option>
            <option value="exact">Exacto</option>
            <option value="startswith">Empieza por</option>
            <option value="endswith">Termina en</option>
            <option value="regex">Expresión regular</option>
          </Select>
          <Input
            label="Canal (opcional)"
            value={triggerDraft.channelId}
            onChange={(event) =>
              setTriggerDraft({ ...triggerDraft, channelId: event.target.value })
            }
            placeholder="ID del canal"
          />
          <Input
            label="Respuesta (TagScript)"
            value={triggerDraft.response}
            onChange={(event) => setTriggerDraft({ ...triggerDraft, response: event.target.value })}
            placeholder="Hola {user}"
          />
        </div>

        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            onClick={handleSaveTrigger}
            loading={busy}
            disabled={!triggerDraft.pattern.trim() || !triggerDraft.response.trim()}
          >
            Guardar trigger
          </Button>
        </div>

        {triggerItems.length > 0 && (
          <ul className="mt-4 divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {triggerItems.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-4 px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block font-mono text-xs text-text-primary">{entry.pattern}</span>
                  <span className="block truncate text-[11px] text-text-muted">
                    {entry.response}
                  </span>
                </span>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge>{entry.type}</Badge>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteTrigger(botId, guildDiscordId, entry.id);
                      setTriggerItems((current) => current.filter((item) => item.id !== entry.id));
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

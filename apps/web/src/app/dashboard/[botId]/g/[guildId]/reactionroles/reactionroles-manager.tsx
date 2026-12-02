'use client';

import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Input, Select } from '@betterbot/ui';
import { planDistribution, reactionRoleTypes, type RolePair } from '@betterbot/discord';
import { createReactionMessage, deleteReactionMessage, type ReactionPairInput } from './actions';

export interface ReactionMessageEntry {
  id: string;
  channelId: string;
  type: string;
  title: string | null;
  published: boolean;
  pairs: Array<{ emoji: string; roleId: string }>;
}

const TYPE_LABELS: Record<string, string> = {
  normal: 'Normal',
  unique: 'Única elección',
  verify: 'Verificación',
  drop: 'Solo quitar',
  binding: 'Vinculante',
  reversed: 'Invertido',
  temp: 'Temporal',
  lock: 'Bloqueado',
};

export function ReactionRolesManager({
  botId,
  guildDiscordId,
  messages,
}: {
  botId: string;
  guildDiscordId: string;
  messages: ReactionMessageEntry[];
}) {
  const [items, setItems] = useState(messages);
  const [channelId, setChannelId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('normal');
  const [pairs, setPairs] = useState<ReactionPairInput[]>([{ emoji: '⭐', roleId: '' }]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const validPairs = useMemo(
    () => pairs.filter((pair) => pair.emoji.trim() && pair.roleId.trim()),
    [pairs],
  );

  const plan = useMemo<ReturnType<typeof planDistribution>>(
    () => planDistribution(validPairs as RolePair[]),
    [validPairs],
  );

  function updatePair(index: number, patch: Partial<ReactionPairInput>) {
    setPairs((current) =>
      current.map((pair, position) => (position === index ? { ...pair, ...patch } : pair)),
    );
  }

  async function handleCreate() {
    setSaving(true);
    setError(null);

    try {
      const result = await createReactionMessage(botId, guildDiscordId, {
        channelId: channelId.trim(),
        title: title.trim() || undefined,
        description: description.trim() || undefined,
        type,
        pairs: validPairs,
      });

      if (!result.ok) {
        setError(result.error ?? 'No se pudo crear el mensaje');
        return;
      }

      setItems((current) => [
        {
          id: result.id ?? `local-${Date.now()}`,
          channelId: channelId.trim(),
          type,
          title: title.trim() || null,
          published: false,
          pairs: validPairs.map((pair) => ({ emoji: pair.emoji, roleId: pair.roleId })),
        },
        ...current,
      ]);
      setPairs([{ emoji: '⭐', roleId: '' }]);
      setTitle('');
      setDescription('');
      setChannelId('');
    } catch {
      setError('No se pudo crear el mensaje');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    await deleteReactionMessage(botId, guildDiscordId, id);
    setItems((current) => current.filter((entry) => entry.id !== id));
  }

  const messageCount = 1 + plan.overflow.length;

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <h2 className="mb-4 text-sm font-medium text-text-primary">Nuevo mensaje de roles</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Identificador del canal"
            value={channelId}
            onChange={(event) => setChannelId(event.target.value)}
            placeholder="123456789012345678"
          />
          <Select label="Tipo" value={type} onChange={(event) => setType(event.target.value)}>
            {reactionRoleTypes.map((value) => (
              <option key={value} value={value}>
                {TYPE_LABELS[value] ?? value}
              </option>
            ))}
          </Select>
          <Input
            label="Título"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Elige tus roles"
          />
          <Input
            label="Descripción"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Selecciona los roles que quieras"
          />
        </div>

        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-text-secondary">Pares de emoji y rol</span>
            <span className="text-xs text-text-muted">
              {validPairs.length} pares · {messageCount} mensaje(s)
            </span>
          </div>

          <ul className="space-y-2">
            {pairs.map((pair, index) => (
              <li key={index} className="grid gap-2 sm:grid-cols-[6rem_1fr_auto]">
                <Input
                  aria-label="Emoji"
                  value={pair.emoji}
                  onChange={(event) => updatePair(index, { emoji: event.target.value })}
                  placeholder="⭐"
                />
                <Input
                  aria-label="Rol"
                  value={pair.roleId}
                  onChange={(event) => updatePair(index, { roleId: event.target.value })}
                  placeholder="ID del rol"
                />
                <button
                  type="button"
                  onClick={() => setPairs((current) => current.filter((_, i) => i !== index))}
                  className="text-xs text-danger hover:opacity-80"
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPairs((current) => [...current, { emoji: '', roleId: '' }])}
              className="text-xs text-accent hover:underline"
            >
              Añadir par
            </button>
            <span className="text-xs text-text-muted">
              Máximo 20 por mensaje; el resto se reparte automáticamente.
            </span>
          </div>
        </div>

        {plan.overflow.length > 0 && (
          <div className="mt-4">
            <Alert variant="warning">
              Se necesitan {messageCount} mensajes: el primero con 20 roles y{' '}
              {plan.overflow.map((bucket, index) => (
                <span key={index}>
                  {index > 0 ? ', ' : ''}
                  {bucket.length} en el siguiente
                </span>
              ))}
              .
            </Alert>
          </div>
        )}

        {error && (
          <div className="mt-4">
            <Alert variant="danger">{error}</Alert>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            onClick={handleCreate}
            loading={saving}
            disabled={!channelId.trim() || validPairs.length === 0}
          >
            Crear mensaje
          </Button>
        </div>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-medium text-text-primary">Mensajes configurados</h2>
        {items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong px-4 py-8 text-center text-sm text-text-secondary">
            No hay mensajes de roles.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-raised">
            {items.map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm text-text-primary">{entry.title ?? 'Sin título'}</p>
                  <p className="mt-0.5 font-mono text-xs text-text-muted">
                    canal {entry.channelId}
                  </p>
                  <p className="mt-1 truncate text-xs text-text-secondary">
                    {entry.pairs.map((pair) => `${pair.emoji} <@&${pair.roleId}>`).join(' · ')}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge tone={entry.published ? 'success' : 'neutral'}>
                    {entry.published ? 'Publicado' : 'Pendiente de publicar'}
                  </Badge>
                  <Badge>{TYPE_LABELS[entry.type] ?? entry.type}</Badge>
                  <button
                    type="button"
                    onClick={() => void handleDelete(entry.id)}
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

'use client';

import { useState } from 'react';
import { Alert, Button, Input, Select } from '@betterbot/ui';
import { addTagAlias, removeTagAlias } from './alias-actions';

export interface AliasRow {
  id: string;
  name: string;
  tagName: string;
}

export function TagAliasesManager({
  botId,
  guildDiscordId,
  tagNames,
  aliases,
}: {
  botId: string;
  guildDiscordId: string;
  tagNames: string[];
  aliases: AliasRow[];
}) {
  const [items, setItems] = useState(aliases);
  const [tagName, setTagName] = useState(tagNames[0] ?? '');
  const [alias, setAlias] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleAdd() {
    setBusy(true);
    setError(null);

    try {
      const result = await addTagAlias(botId, guildDiscordId, { tagName, alias });
      if (!result.ok) {
        setError(result.error ?? 'No se pudo añadir el alias');
        return;
      }
      setItems((current) => [
        ...current,
        { id: `local-${Date.now()}`, name: alias.trim().toLowerCase(), tagName },
      ]);
      setAlias('');
    } catch {
      setError('No se pudo añadir el alias');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="aliases"
      className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
    >
      <h2 className="mb-1 text-sm font-medium text-text-primary">Aliases de tags</h2>
      <p className="mb-4 text-xs text-text-muted">Un alias responde igual que el tag original.</p>

      {tagNames.length === 0 ? (
        <p className="text-xs text-text-secondary">Crea un tag antes de añadir aliases.</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Select
              label="Tag"
              value={tagName}
              onChange={(event) => setTagName(event.target.value)}
            >
              {tagNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
            <Input
              label="Alias"
              value={alias}
              onChange={(event) => setAlias(event.target.value)}
              placeholder="reglas-oficiales"
            />
            <div className="flex items-end">
              <Button
                type="button"
                onClick={handleAdd}
                loading={busy}
                disabled={!alias.trim() || !tagName}
                className="w-full"
              >
                Añadir alias
              </Button>
            </div>
          </div>

          {error && (
            <div className="mt-4">
              <Alert variant="danger">{error}</Alert>
            </div>
          )}

          {items.length > 0 && (
            <ul className="mt-4 divide-y divide-border-subtle rounded-lg border border-border-subtle">
              {items.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between px-3 py-2.5">
                  <span className="font-mono text-xs text-text-primary">
                    {entry.name} → {entry.tagName}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeTagAlias(botId, guildDiscordId, entry.id);
                      setItems((current) => current.filter((item) => item.id !== entry.id));
                    }}
                    className="text-xs text-danger hover:opacity-80"
                  >
                    Eliminar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

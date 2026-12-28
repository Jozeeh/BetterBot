'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Alert, Badge } from '@betterbot/ui';
import { setModuleEnabled } from './actions';

export interface ModuleToggleEntry {
  key: string;
  label: string;
  description: string;
  href: string;
  enabled: boolean;
  alwaysOn: boolean;
  /** Indica si el módulo tiene configuración guardada. */
  configured: boolean;
}

export function ModulesManager({
  botId,
  guildDiscordId,
  modules,
}: {
  botId: string;
  guildDiscordId: string;
  modules: ModuleToggleEntry[];
}) {
  const [items, setItems] = useState(modules);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeCount = items.filter((item) => item.enabled || item.alwaysOn).length;
  const toggleable = items.filter((item) => !item.alwaysOn);
  const noneActive = toggleable.every((item) => !item.enabled);

  async function toggle(entry: ModuleToggleEntry) {
    const next = !entry.enabled;
    setPending(entry.key);
    setError(null);
    setItems((current) =>
      current.map((item) => (item.key === entry.key ? { ...item, enabled: next } : item)),
    );

    try {
      const result = await setModuleEnabled(botId, guildDiscordId, entry.key, next);
      if (!result.ok) {
        throw new Error(result.error ?? 'No se pudo guardar el cambio');
      }
    } catch (caught) {
      setItems((current) =>
        current.map((item) => (item.key === entry.key ? { ...item, enabled: !next } : item)),
      );
      setError(
        caught instanceof Error && caught.message
          ? `${entry.label}: ${caught.message}`
          : `No se pudo cambiar el estado de ${entry.label}`,
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-4">
      <Alert variant="info">
        Un módulo desactivado no ejecuta sus comandos ni responde a eventos en este servidor. Su
        configuración se conserva y se recupera al volver a activarlo. Los cambios llegan al bot en
        unos segundos.
      </Alert>

      {error && <Alert variant="danger">{error}</Alert>}

      {noneActive && (
        <div className="rounded-lg border border-border-strong px-4 py-8 text-center">
          <p className="text-sm font-medium text-text-primary">
            Ningún módulo opcional está activo
          </p>
          <p className="mt-1 text-sm text-text-secondary">
            Activa los módulos que quieras usar en este servidor. Mientras tanto solo funcionan la
            moderación y los comandos básicos.
          </p>
        </div>
      )}

      <p className="text-xs text-text-muted">
        {activeCount} de {items.length} módulos activos
      </p>

      <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-raised">
        {items.map((entry) => {
          const checked = entry.enabled || entry.alwaysOn;
          return (
            <li key={entry.key} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/dashboard/${botId}/g/${guildDiscordId}/${entry.href}`}
                    className="text-sm font-medium text-text-primary hover:underline"
                  >
                    {entry.label}
                  </Link>
                  {entry.alwaysOn && <Badge tone="success">Siempre activo</Badge>}
                  {!entry.alwaysOn && !entry.enabled && entry.configured && (
                    <Badge>Configuración guardada</Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-text-secondary">{entry.description}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={`${checked ? 'Desactivar' : 'Activar'} ${entry.label}`}
                disabled={entry.alwaysOn || pending === entry.key}
                onClick={() => void toggle(entry)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:opacity-60 ${
                  checked ? 'border-accent bg-accent' : 'border-border-strong bg-surface'
                }`}
              >
                <span
                  className={`inline-block size-4 rounded-full border transition-transform ${
                    checked
                      ? 'translate-x-6 border-on-accent bg-on-accent'
                      : 'translate-x-1 border-border-strong bg-surface-raised'
                  }`}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

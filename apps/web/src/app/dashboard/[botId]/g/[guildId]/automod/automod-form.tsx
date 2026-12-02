'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Input } from '@betterbot/ui';
import {
  automodRules,
  punishmentLabels,
  type Punishment,
  type PunishmentType,
} from '@betterbot/discord';
import { saveAutomod } from './actions';

export interface AutomodRuleState {
  rule: string;
  enabled: boolean;
  threshold?: number;
  window?: number;
  values?: string[];
  punishments: Punishment[];
  channels?: string[];
}

const PUNISHMENT_ORDER: PunishmentType[] = [
  'delete',
  'warn',
  'timeout',
  'kick',
  'ban',
  'message',
  'dm',
];

function initialState(rule: string, existing?: AutomodRuleState): AutomodRuleState {
  if (existing) {
    return existing;
  }
  const definition = automodRules.find((entry) => entry.key === rule);
  return {
    rule,
    enabled: false,
    threshold: definition?.threshold?.default,
    window: definition?.window ? 10 : undefined,
    values: [],
    punishments: [{ type: 'delete' }],
    channels: [],
  };
}

export function AutomodForm({
  botId,
  guildDiscordId,
  initialStates,
  honeypotCount,
}: {
  botId: string;
  guildDiscordId: string;
  initialStates: AutomodRuleState[];
  honeypotCount: number;
}) {
  const [states, setStates] = useState<AutomodRuleState[]>(
    automodRules.map((definition) =>
      initialState(
        definition.key,
        initialStates.find((state) => state.rule === definition.key),
      ),
    ),
  );
  const [expanded, setExpanded] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function update(rule: string, patch: Partial<AutomodRuleState>) {
    setStates((current) =>
      current.map((entry) => (entry.rule === rule ? { ...entry, ...patch } : entry)),
    );
  }

  function togglePunishment(rule: string, type: PunishmentType) {
    setStates((current) =>
      current.map((entry) => {
        if (entry.rule !== rule) {
          return entry;
        }
        const exists = entry.punishments.some((punishment) => punishment.type === type);
        return {
          ...entry,
          punishments: exists
            ? entry.punishments.filter((punishment) => punishment.type !== type)
            : [...entry.punishments, { type }],
        };
      }),
    );
  }

  const activeCount = states.filter((state) => state.enabled).length;

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);

    try {
      const result = await saveAutomod(botId, guildDiscordId, JSON.stringify(states));
      if (!result.ok) {
        setError(result.error ?? 'No se pudo guardar la configuración');
        return;
      }
      setSaved(true);
    } catch {
      setError('No se pudo guardar la configuración');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div id="reglas" className="scroll-mt-6 space-y-4">
      <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface-raised px-4 py-3">
        <span className="text-sm text-text-secondary">
          {activeCount} de {automodRules.length} reglas activas
        </span>
        <Button type="button" size="sm" onClick={handleSave} loading={saving}>
          Guardar cambios
        </Button>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {saved && <Alert variant="success">Configuración guardada.</Alert>}

      {honeypotCount > 0 && (
        <p className="text-xs text-text-muted">
          Hay {honeypotCount} canales trampa configurados desde la base de datos.
        </p>
      )}

      <ul className="space-y-2">
        {automodRules.map((definition) => {
          const state = states.find((entry) => entry.rule === definition.key);
          if (!state) {
            return null;
          }
          const isOpen = expanded === definition.key;

          return (
            <li
              key={definition.key}
              className="rounded-lg border border-border-subtle bg-surface-raised"
            >
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <label className="flex min-w-0 flex-1 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={state.enabled}
                    onChange={(event) => update(definition.key, { enabled: event.target.checked })}
                    className="size-4 rounded border-border-strong"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-text-primary">
                      {definition.label}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-text-secondary">
                      {definition.description}
                    </span>
                  </span>
                </label>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone={state.enabled ? 'success' : 'neutral'}>
                    {state.enabled ? 'Activa' : 'Inactiva'}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : definition.key)}
                    className="text-xs text-text-muted transition-colors hover:text-text-primary"
                  >
                    {isOpen ? 'Cerrar' : 'Configurar'}
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="space-y-4 border-t border-border-subtle px-4 py-4">
                  {definition.threshold && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Input
                        label={definition.threshold.label}
                        type="number"
                        min={definition.threshold.min}
                        max={definition.threshold.max}
                        value={state.threshold ?? definition.threshold.default}
                        onChange={(event) =>
                          update(definition.key, { threshold: Number(event.target.value) })
                        }
                      />
                      {definition.window && (
                        <Input
                          label="Intervalo (segundos)"
                          type="number"
                          min={1}
                          max={600}
                          value={state.window ?? 10}
                          onChange={(event) =>
                            update(definition.key, { window: Number(event.target.value) })
                          }
                        />
                      )}
                    </div>
                  )}

                  {definition.list && (
                    <Input
                      label="Valores (separados por comas)"
                      value={(state.values ?? []).join(', ')}
                      placeholder="palabra1, palabra2, ejemplo.com"
                      onChange={(event) =>
                        update(definition.key, {
                          values: event.target.value
                            .split(',')
                            .map((value) => value.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                  )}

                  <div>
                    <p className="mb-2 text-xs font-medium text-text-secondary">Castigos</p>
                    <div className="flex flex-wrap gap-2">
                      {PUNISHMENT_ORDER.map((type) => {
                        const active = state.punishments.some(
                          (punishment) => punishment.type === type,
                        );
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => togglePunishment(definition.key, type)}
                            aria-pressed={active}
                            className={[
                              'rounded-md border px-2.5 py-1 text-xs transition-colors',
                              active
                                ? 'border-accent bg-accent-soft text-text-primary'
                                : 'border-border-strong text-text-secondary hover:border-text-muted',
                            ].join(' ')}
                          >
                            {punishmentLabels[type]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {state.punishments.some(
                    (punishment) => punishment.type === 'timeout' || punishment.type === 'ban',
                  ) && (
                    <Input
                      label="Duración del castigo temporal (segundos)"
                      type="number"
                      min={60}
                      max={2419200}
                      value={
                        state.punishments.find((p) => p.durationS !== undefined)?.durationS ?? 600
                      }
                      onChange={(event) =>
                        update(definition.key, {
                          punishments: state.punishments.map((punishment) =>
                            punishment.type === 'timeout' || punishment.type === 'ban'
                              ? { ...punishment, durationS: Number(event.target.value) }
                              : punishment,
                          ),
                        })
                      }
                    />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Alert, Button, Input } from '@betterbot/ui';
import { saveLevelConfig, type LevelConfigInput } from './actions';

export function LevelForm({
  botId,
  guildDiscordId,
  initial,
}: {
  botId: string;
  guildDiscordId: string;
  initial: LevelConfigInput;
}) {
  const [values, setValues] = useState<LevelConfigInput>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function update<K extends keyof LevelConfigInput>(key: K, value: LevelConfigInput[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function updateReward(index: number, patch: Partial<{ level: number; roleId: string }>) {
    setValues((current) => ({
      ...current,
      rewards: current.rewards.map((reward, position) =>
        position === index ? { ...reward, ...patch } : reward,
      ),
    }));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const result = await saveLevelConfig(botId, guildDiscordId, values);
      if (!result.ok) {
        setError(result.error ?? 'No se pudo guardar');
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
    <div className="space-y-6">
      <section
        id="configuracion"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-medium text-text-primary">Sistema de niveles</h2>
          <label className="flex items-center gap-2 text-sm text-text-secondary">
            <input
              type="checkbox"
              checked={values.enabled}
              onChange={(event) => update('enabled', event.target.checked)}
              className="size-4 rounded border-border-strong"
            />
            Activado
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="XP mínimo por mensaje"
            type="number"
            min={1}
            max={1000}
            value={values.xpMin}
            onChange={(event) => update('xpMin', Number(event.target.value))}
          />
          <Input
            label="XP máximo por mensaje"
            type="number"
            min={1}
            max={1000}
            value={values.xpMax}
            onChange={(event) => update('xpMax', Number(event.target.value))}
          />
          <Input
            label="Canal de avisos de nivel"
            value={values.channelId}
            onChange={(event) => update('channelId', event.target.value)}
            placeholder="Opcional"
          />
        </div>
      </section>

      <section
        id="recompensas"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-medium text-text-primary">Recompensas por nivel</h2>
          <button
            type="button"
            onClick={() => update('rewards', [...values.rewards, { level: 5, roleId: '' }])}
            className="text-xs text-accent hover:underline"
          >
            Añadir recompensa
          </button>
        </div>

        {values.rewards.length === 0 ? (
          <p className="text-xs text-text-muted">Sin recompensas configuradas.</p>
        ) : (
          <ul className="space-y-2">
            {values.rewards.map((reward, index) => (
              <li key={index} className="grid gap-2 sm:grid-cols-[8rem_1fr_auto]">
                <Input
                  aria-label="Nivel"
                  type="number"
                  min={1}
                  value={reward.level}
                  onChange={(event) => updateReward(index, { level: Number(event.target.value) })}
                />
                <Input
                  aria-label="Rol"
                  value={reward.roleId}
                  onChange={(event) => updateReward(index, { roleId: event.target.value })}
                  placeholder="ID del rol"
                />
                <button
                  type="button"
                  onClick={() =>
                    update(
                      'rewards',
                      values.rewards.filter((_, position) => position !== index),
                    )
                  }
                  className="text-xs text-danger hover:opacity-80"
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error && <Alert variant="danger">{error}</Alert>}
      {saved && <Alert variant="success">Configuración guardada.</Alert>}

      <div className="flex justify-end">
        <Button type="button" onClick={handleSave} loading={saving}>
          Guardar cambios
        </Button>
      </div>
    </div>
  );
}

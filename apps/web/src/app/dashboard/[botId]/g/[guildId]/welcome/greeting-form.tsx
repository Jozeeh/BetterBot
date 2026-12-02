'use client';

import { useState } from 'react';
import { Alert, Button, Input } from '@betterbot/ui';
import { saveGreetings, type GreetingInput } from './actions';

const VARIABLES = [
  '{mention}',
  '{user}',
  '{server}',
  '{user(id)}',
  '{server(members)}',
  '{random: a ~ b}',
];

export function GreetingForm({
  botId,
  guildDiscordId,
  initial,
}: {
  botId: string;
  guildDiscordId: string;
  initial: GreetingInput;
}) {
  const [values, setValues] = useState<GreetingInput>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function update<K extends keyof GreetingInput>(key: K, value: GreetingInput[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const result = await saveGreetings(botId, guildDiscordId, values);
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
        id="entrada"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <h2 className="mb-4 text-sm font-medium text-text-primary">Bienvenida</h2>
        <div className="grid gap-4">
          <Input
            label="Canal de bienvenidas"
            value={values.welcomeChannel}
            onChange={(event) => update('welcomeChannel', event.target.value)}
            placeholder="123456789012345678"
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-text-primary">Mensaje de bienvenida</span>
            <textarea
              value={values.welcomeMessage}
              onChange={(event) => update('welcomeMessage', event.target.value)}
              rows={3}
              className="rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
              placeholder="Bienvenido {mention} a {server}"
            />
          </label>
          <Input
            label="Mensaje privado al entrar (opcional)"
            value={values.joinDm}
            onChange={(event) => update('joinDm', event.target.value)}
            placeholder="Gracias por unirte"
          />
          <label className="flex items-center gap-3 text-sm text-text-secondary">
            <input
              type="checkbox"
              checked={values.dmEnabled}
              onChange={(event) => update('dmEnabled', event.target.checked)}
              className="size-4 rounded border-border-strong"
            />
            Enviar el mensaje privado al entrar
          </label>
        </div>
      </section>

      <section
        id="despedida"
        className="scroll-mt-6 rounded-lg border border-border-subtle bg-surface-raised p-6"
      >
        <h2 className="mb-4 text-sm font-medium text-text-primary">Despedida y baneo</h2>
        <div className="grid gap-4">
          <Input
            label="Canal de despedidas"
            value={values.farewellChannel}
            onChange={(event) => update('farewellChannel', event.target.value)}
            placeholder="123456789012345678"
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-text-primary">Mensaje de despedida</span>
            <textarea
              value={values.farewellMessage}
              onChange={(event) => update('farewellMessage', event.target.value)}
              rows={2}
              className="rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
              placeholder="{user} ha salido de {server}"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-text-primary">Mensaje de baneo</span>
            <textarea
              value={values.banMessage}
              onChange={(event) => update('banMessage', event.target.value)}
              rows={2}
              className="rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
              placeholder="{user} ha sido baneado"
            />
          </label>
        </div>
      </section>

      <section className="rounded-lg border border-border-subtle bg-surface-raised p-4">
        <p className="mb-2 text-xs font-medium text-text-secondary">Variables disponibles</p>
        <div className="flex flex-wrap gap-2">
          {VARIABLES.map((variable) => (
            <code
              key={variable}
              className="rounded bg-surface-overlay px-2 py-0.5 text-xs text-text-secondary"
            >
              {variable}
            </code>
          ))}
        </div>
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

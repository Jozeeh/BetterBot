'use client';

import { useState } from 'react';
import { Button, Input } from '@betterbot/ui';

interface SetupValues {
  welcomeChannel: string;
  farewellChannel: string;
  logChannel: string;
  suggestionsChannel: string;
  enableLogging: boolean;
  enableWelcome: boolean;
  enableSuggestions: boolean;
}

export function SetupForm({
  initial,
  action,
}: {
  initial: SetupValues;
  action: (formData: FormData) => void;
}) {
  const [values, setValues] = useState<SetupValues>(initial);

  function update<K extends keyof SetupValues>(key: K, value: SetupValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  return (
    <form action={action} className="space-y-6">
      <fieldset className="space-y-4 rounded-lg border border-border-subtle p-4">
        <legend className="px-1 text-sm font-medium text-text-primary">Canales</legend>
        <p className="text-xs text-text-muted">
          Indica el identificador del canal (clic derecho sobre el canal con el modo desarrollador
          activo).
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            name="welcomeChannel"
            label="Canal de bienvenidas"
            value={values.welcomeChannel}
            onChange={(event) => update('welcomeChannel', event.target.value)}
            placeholder="123456789012345678"
          />
          <Input
            name="farewellChannel"
            label="Canal de despedidas"
            value={values.farewellChannel}
            onChange={(event) => update('farewellChannel', event.target.value)}
            placeholder="123456789012345678"
          />
          <Input
            name="logChannel"
            label="Canal de registros"
            value={values.logChannel}
            onChange={(event) => update('logChannel', event.target.value)}
            placeholder="123456789012345678"
          />
          <Input
            name="suggestionsChannel"
            label="Canal de sugerencias"
            value={values.suggestionsChannel}
            onChange={(event) => update('suggestionsChannel', event.target.value)}
            placeholder="123456789012345678"
          />
        </div>
      </fieldset>

      <fieldset className="space-y-3 rounded-lg border border-border-subtle p-4">
        <legend className="px-1 text-sm font-medium text-text-primary">Módulos</legend>
        {[
          { name: 'enableLogging', label: 'Activar registros', checked: values.enableLogging },
          { name: 'enableWelcome', label: 'Activar bienvenidas', checked: values.enableWelcome },
          {
            name: 'enableSuggestions',
            label: 'Activar sugerencias',
            checked: values.enableSuggestions,
          },
        ].map((option) => (
          <label key={option.name} className="flex items-center gap-3 text-sm text-text-secondary">
            <input
              type="checkbox"
              name={option.name}
              checked={option.checked}
              onChange={(event) =>
                update(option.name as keyof SetupValues, event.target.checked as never)
              }
              className="size-4 rounded border-border-strong"
            />
            {option.label}
          </label>
        ))}
      </fieldset>

      <div className="flex justify-end">
        <Button type="submit">Guardar configuración</Button>
      </div>
    </form>
  );
}

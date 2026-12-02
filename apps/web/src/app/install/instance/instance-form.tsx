'use client';

import { useState } from 'react';
import { Button, Input } from '@betterbot/ui';

interface Labels {
  name: string;
  url: string;
  timezone: string;
  mode: string;
  modeLite: string;
  modeLiteDescription: string;
  modeScale: string;
  modeScaleDescription: string;
  storage: string;
  storageLocal: string;
  storageS3: string;
  smtp: string;
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPassword: string;
  smtpFrom: string;
}

export function InstanceForm({
  labels,
  action,
}: {
  labels: Labels;
  action: (formData: FormData) => void;
}) {
  const [mode, setMode] = useState<'lite' | 'scale'>('lite');

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="mode" value={mode} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="name" label={labels.name} defaultValue="BetterBot" required />
        <Input
          name="url"
          label={labels.url}
          type="url"
          defaultValue="http://localhost:3000"
          required
        />
        <Input name="timezone" label={labels.timezone} defaultValue="Europe/Madrid" required />
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-text-primary">{labels.storage}</span>
          <select
            name="storage"
            className="h-10 rounded-md border border-border-strong bg-surface px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
          >
            <option value="local">{labels.storageLocal}</option>
            <option value="s3">{labels.storageS3}</option>
          </select>
        </div>
      </div>

      <div>
        <span className="mb-2 block text-sm font-medium text-text-primary">{labels.mode}</span>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            {
              value: 'lite' as const,
              label: labels.modeLite,
              description: labels.modeLiteDescription,
            },
            {
              value: 'scale' as const,
              label: labels.modeScale,
              description: labels.modeScaleDescription,
            },
          ].map((option) => {
            const active = mode === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setMode(option.value)}
                aria-pressed={active}
                className={[
                  'rounded-lg border p-4 text-left transition-colors',
                  active
                    ? 'border-accent bg-accent-soft'
                    : 'border-border-strong bg-surface hover:border-text-muted',
                ].join(' ')}
              >
                <span className="block text-sm font-medium text-text-primary">{option.label}</span>
                <span className="mt-1 block text-xs text-text-secondary">{option.description}</span>
              </button>
            );
          })}
        </div>
      </div>

      <fieldset className="space-y-4 rounded-lg border border-border-subtle p-4">
        <legend className="px-1 text-sm font-medium text-text-primary">{labels.smtp}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input name="smtpHost" label={labels.smtpHost} />
          <Input name="smtpPort" label={labels.smtpPort} type="number" placeholder="587" />
          <Input name="smtpUser" label={labels.smtpUser} autoComplete="off" />
          <Input
            name="smtpPassword"
            label={labels.smtpPassword}
            type="password"
            autoComplete="off"
          />
          <Input name="smtpFrom" label={labels.smtpFrom} type="email" className="sm:col-span-2" />
        </div>
        <p className="text-xs text-text-muted">Puedes configurar el correo más adelante.</p>
      </fieldset>

      <div className="flex justify-end">
        <Button type="submit">Continuar</Button>
      </div>
    </form>
  );
}

'use client';

import { useState } from 'react';
import { Button } from '@betterbot/ui';

const options = [
  { value: 'es', label: 'Español', description: 'Interfaz en español' },
  { value: 'en', label: 'English', description: 'Interface in English' },
] as const;

export function LanguageForm({ action }: { action: (formData: FormData) => void }) {
  const [selected, setSelected] = useState<'es' | 'en'>('es');

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="language" value={selected} />
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map((option) => {
          const active = selected === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => setSelected(option.value)}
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
      <div className="flex justify-end">
        <Button type="submit">Continuar</Button>
      </div>
    </form>
  );
}

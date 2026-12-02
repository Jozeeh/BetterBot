'use client';

import { useRef, useState } from 'react';
import { Alert, Button, Input } from '@betterbot/ui';
import type {
  DatabaseProvider,
  TestConnectionInput,
  TestConnectionResult,
} from '@/lib/install/types';

interface ProviderOption {
  value: DatabaseProvider;
  label: string;
  description: string;
}

interface Labels {
  path: string;
  host: string;
  port: string;
  name: string;
  user: string;
  password: string;
  schema: string;
  ssl: string;
  test: string;
  testing: string;
  success: string;
}

export function DatabaseForm({
  providers,
  labels,
  onTest,
  action,
}: {
  providers: ProviderOption[];
  labels: Labels;
  onTest: (payload: TestConnectionInput) => Promise<TestConnectionResult>;
  action: (formData: FormData) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [provider, setProvider] = useState<DatabaseProvider>('sqlite');
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<TestConnectionResult | null>(null);

  function collect(): TestConnectionInput {
    const form = formRef.current;
    const data = form ? new FormData(form) : new FormData();
    return {
      provider,
      path: String(data.get('path') ?? ''),
      host: String(data.get('host') ?? ''),
      port: String(data.get('port') ?? ''),
      name: String(data.get('name') ?? ''),
      user: String(data.get('user') ?? ''),
      password: String(data.get('password') ?? ''),
      schema: String(data.get('schema') ?? ''),
      ssl: data.get('ssl') === 'on',
    };
  }

  async function handleTest() {
    setTesting(true);
    setResult(null);
    try {
      setResult(await onTest(collect()));
    } catch {
      setResult({ ok: false, message: 'No se pudo completar la comprobación' });
    } finally {
      setTesting(false);
    }
  }

  return (
    <form ref={formRef} action={action} className="space-y-6">
      <input type="hidden" name="provider" value={provider} />

      <div className="grid gap-3 sm:grid-cols-3">
        {providers.map((option) => {
          const active = provider === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                setProvider(option.value);
                setResult(null);
              }}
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

      {provider === 'sqlite' ? (
        <Input
          name="path"
          label={labels.path}
          defaultValue="./data/betterbot.db"
          hint="Ruta relativa al directorio de trabajo o absoluta."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Input name="host" label={labels.host} defaultValue="localhost" required />
          <Input
            name="port"
            label={labels.port}
            type="number"
            defaultValue={provider === 'postgresql' ? '5432' : '3306'}
            required
          />
          <Input name="name" label={labels.name} required />
          <Input name="user" label={labels.user} required />
          <Input name="password" label={labels.password} type="password" />
          {provider === 'postgresql' && (
            <Input name="schema" label={labels.schema} defaultValue="public" />
          )}
          <label className="flex items-center gap-2 self-end text-sm text-text-secondary">
            <input type="checkbox" name="ssl" className="size-4 rounded border-border-strong" />
            {labels.ssl}
          </label>
        </div>
      )}

      {result && (
        <Alert variant={result.ok ? 'success' : 'danger'}>
          {result.ok ? labels.success : result.message}
        </Alert>
      )}

      <div className="flex items-center justify-between">
        <Button type="button" variant="secondary" onClick={handleTest} loading={testing}>
          {testing ? labels.testing : labels.test}
        </Button>
        <Button type="submit" disabled={result ? !result.ok : false}>
          Continuar
        </Button>
      </div>
    </form>
  );
}

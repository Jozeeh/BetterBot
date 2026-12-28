'use client';

import { useState } from 'react';
import { Alert, Button, Input } from '@betterbot/ui';

interface Labels {
  token: string;
  tokenHint: string;
  appId: string;
  publicKey: string;
  clientSecret: string;
  validate: string;
  validating: string;
  valid: string;
  invalid: string;
  invite: string;
  skip: string;
}

interface ValidationResult {
  ok: boolean;
  message: string;
  name?: string;
  avatarUrl?: string | null;
  inviteUrl?: string;
}

export function BotForm({
  labels,
  action,
  skip,
  validate,
}: {
  labels: Labels;
  action: (formData: FormData) => void;
  skip: (formData: FormData) => void;
  validate: (payload: { token: string; appId: string }) => Promise<ValidationResult>;
}) {
  const [result, setResult] = useState<ValidationResult | null>(null);
  const [validating, setValidating] = useState(false);
  const [token, setToken] = useState('');
  const [appId, setAppId] = useState('');

  async function handleValidate() {
    setValidating(true);
    setResult(null);
    try {
      setResult(await validate({ token, appId }));
    } catch {
      setResult({ ok: false, message: labels.invalid });
    } finally {
      setValidating(false);
    }
  }

  return (
    <form action={action} className="space-y-5">
      <Input
        name="token"
        label={labels.token}
        type="password"
        required
        autoComplete="off"
        hint={labels.tokenHint}
        value={token}
        onChange={(event) => setToken(event.target.value)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          name="appId"
          label={labels.appId}
          required
          value={appId}
          onChange={(event) => setAppId(event.target.value)}
        />
        <Input name="publicKey" label={labels.publicKey} autoComplete="off" />
      </div>
      <Input name="clientSecret" label={labels.clientSecret} type="password" autoComplete="off" />

      {result && (
        <Alert variant={result.ok ? 'success' : 'danger'}>
          <p>{result.ok ? `${labels.valid}: ${result.name ?? ''}` : result.message}</p>
          {result.ok && result.inviteUrl && (
            <a
              href={result.inviteUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="mt-2 inline-block underline"
            >
              {labels.invite}
            </a>
          )}
        </Alert>
      )}

      <div className="flex items-center justify-between">
        <Button type="button" variant="secondary" onClick={handleValidate} loading={validating}>
          {validating ? labels.validating : labels.validate}
        </Button>
        <div className="flex items-center gap-3">
          <Button type="submit" variant="ghost" formAction={skip}>
            {labels.skip}
          </Button>
          <Button type="submit" disabled={!result?.ok}>
            Continuar
          </Button>
        </div>
      </div>
    </form>
  );
}

'use client';

import { useState } from 'react';
import { Alert, Button, Input } from '@betterbot/ui';

interface ValidationResult {
  ok: boolean;
  message: string;
  name?: string;
  inviteUrl?: string;
}

export function NewBotForm({
  action,
  validate,
}: {
  action: (formData: FormData) => void;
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
    } finally {
      setValidating(false);
    }
  }

  return (
    <form action={action} className="space-y-5">
      <Input name="name" label="Nombre del bot" required placeholder="Mi bot" />
      <Input
        name="token"
        label="Token del bot"
        type="password"
        required
        autoComplete="off"
        hint="Se almacena cifrado y nunca se muestra de nuevo."
        value={token}
        onChange={(event) => setToken(event.target.value)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          name="appId"
          label="Application ID"
          required
          value={appId}
          onChange={(event) => setAppId(event.target.value)}
        />
        <Input name="publicKey" label="Public Key" autoComplete="off" />
      </div>

      {result && (
        <Alert variant={result.ok ? 'success' : 'danger'}>
          {result.ok ? `Credenciales verificadas: ${result.name ?? ''}` : result.message}
        </Alert>
      )}

      <div className="flex items-center justify-between">
        <Button type="button" variant="secondary" onClick={handleValidate} loading={validating}>
          Validar credenciales
        </Button>
        <Button type="submit" disabled={!result?.ok}>
          Añadir bot
        </Button>
      </div>
    </form>
  );
}

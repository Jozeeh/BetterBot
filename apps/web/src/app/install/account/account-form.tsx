'use client';

import { useState } from 'react';
import { Alert, Button, Input } from '@betterbot/ui';

interface Labels {
  email: string;
  username: string;
  password: string;
  passwordConfirm: string;
  passwordHint: string;
  mismatch: string;
  totp: string;
  totpHint: string;
}

export function AccountForm({
  labels,
  action,
  initialIssues = [],
}: {
  labels: Labels;
  action: (formData: FormData) => void;
  initialIssues?: string[];
}) {
  const [issues, setIssues] = useState<string[]>(initialIssues);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    if (data.get('password') !== data.get('passwordConfirm')) {
      event.preventDefault();
      setIssues([labels.mismatch]);
      return;
    }
    setIssues([]);
  }

  return (
    <form action={action} onSubmit={handleSubmit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="email" type="email" label={labels.email} required autoComplete="email" />
        <Input
          name="username"
          label={labels.username}
          required
          autoComplete="username"
          pattern="[a-zA-Z0-9._\-]{3,32}"
        />
        <Input
          name="password"
          type="password"
          label={labels.password}
          required
          autoComplete="new-password"
          hint={labels.passwordHint}
        />
        <Input
          name="passwordConfirm"
          type="password"
          label={labels.passwordConfirm}
          required
          autoComplete="new-password"
        />
      </div>

      <label className="flex items-start gap-3 rounded-md border border-border-strong bg-surface p-3">
        <input type="checkbox" name="totp" className="mt-0.5 size-4 rounded border-border-strong" />
        <span>
          <span className="block text-sm font-medium text-text-primary">{labels.totp}</span>
          <span className="mt-0.5 block text-xs text-text-muted">{labels.totpHint}</span>
        </span>
      </label>

      {issues.length > 0 && (
        <Alert variant="danger">
          <ul className="list-inside list-disc space-y-1">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </Alert>
      )}

      <div className="flex justify-end">
        <Button type="submit">Continuar</Button>
      </div>
    </form>
  );
}

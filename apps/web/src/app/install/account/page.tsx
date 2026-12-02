import { redirect } from 'next/navigation';
import { defaultLocale, getDictionary } from '@betterbot/i18n';
import { isInstalled, readInstallState, writeInstallState } from '@/lib/install/state';
import { StepIndicator } from '../steps';
import { AccountForm } from './account-form';
import { validateAccountAction } from './actions';

export const dynamic = 'force-dynamic';

const STEP_ORDER = [
  'language',
  'database',
  'account',
  'instance',
  'integrations',
  'bot',
  'summary',
] as const;

export default async function AccountPage() {
  if (await isInstalled()) {
    redirect('/install/locked');
  }

  const state = await readInstallState();
  if (!state) {
    redirect('/install');
  }
  if (!state.database) {
    redirect('/install/database');
  }

  const dict = await getDictionary(defaultLocale);
  const t = dict.install.account;

  async function saveAccount(formData: FormData) {
    'use server';
    const current = await readInstallState();
    if (!current) {
      redirect('/install');
    }

    const email = String(formData.get('email') ?? '')
      .trim()
      .toLowerCase();
    const username = String(formData.get('username') ?? '').trim();
    const passwordHash = await hashPasswordForStorage(String(formData.get('password') ?? ''));

    await writeInstallState({
      ...current,
      account: { email, username },
      passwordHash,
      totpRequested: formData.get('totp') === 'on',
      step: 'instance',
      updatedAt: new Date().toISOString(),
    });
    redirect('/install/instance');
  }

  return (
    <div className="space-y-6">
      <StepIndicator
        steps={STEP_ORDER.map((key) => ({ key, label: dict.install.steps[key] }))}
        current={2}
      />
      <div className="rounded-lg border border-border-subtle bg-surface-raised px-6 py-6">
        <h1 className="text-lg font-semibold text-text-primary">{t.title}</h1>
        <p className="mt-1 mb-6 text-sm text-text-secondary">{t.description}</p>
        <AccountForm
          action={saveAccount}
          validate={validateAccountAction}
          labels={{
            email: t.email,
            username: t.username,
            password: t.password,
            passwordConfirm: t.passwordConfirm,
            passwordHint: t.passwordHint,
            mismatch: t.mismatch,
            totp: t.totp,
            totpHint: t.totpHint,
          }}
        />
      </div>
    </div>
  );
}

async function hashPasswordForStorage(password: string): Promise<string> {
  const { hashPassword } = await import('@/lib/auth/password');
  return hashPassword(password);
}

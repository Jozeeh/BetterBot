import { redirect } from 'next/navigation';
import { defaultLocale, getDictionary } from '@betterbot/i18n';
import { isInstalled, readInstallState, writeInstallState } from '@/lib/install/state';
import { evaluatePassword, isEmailValid, isUsernameValid } from '@/lib/install/validation';
import { hashPassword } from '@/lib/auth/password';
import { StepIndicator } from '../steps';
import { AccountForm } from './account-form';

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

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ issues?: string }>;
}) {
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
  const params = await searchParams;
  const initialIssues = params.issues ? params.issues.split('|') : [];

  async function saveAccount(formData: FormData) {
    'use server';
    const current = await readInstallState();
    if (!current) {
      redirect('/install');
    }

    const email = String(formData.get('email') ?? '')
      .trim()
      .toLowerCase();
    // El inicio de sesión por usuario no distingue mayúsculas; se guarda en minúsculas.
    const username = String(formData.get('username') ?? '')
      .trim()
      .toLowerCase();
    const password = String(formData.get('password') ?? '');
    const confirm = String(formData.get('passwordConfirm') ?? '');

    const issues: string[] = [];
    if (!isEmailValid(email)) {
      issues.push('El correo electrónico no es válido');
    }
    if (!isUsernameValid(username)) {
      issues.push('El usuario debe tener entre 3 y 32 caracteres alfanuméricos');
    }
    if (password !== confirm) {
      issues.push('Las contraseñas no coinciden');
    }
    const policy = evaluatePassword(password);
    if (!policy.valid) {
      issues.push(...policy.issues);
    }

    if (issues.length > 0) {
      redirect(`/install/account?issues=${encodeURIComponent(issues.join('|'))}`);
    }

    const passwordHash = await hashPassword(password);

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
          initialIssues={initialIssues}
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

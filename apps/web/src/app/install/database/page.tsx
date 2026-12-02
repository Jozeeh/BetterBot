import { redirect } from 'next/navigation';
import { defaultLocale, getDictionary } from '@betterbot/i18n';
import { isInstalled, readInstallState, writeInstallState } from '@/lib/install/state';
import { buildConnectionString } from '@betterbot/core/database';
import { StepIndicator } from '../steps';
import { DatabaseForm } from './database-form';
import { testConnectionAction, type TestConnectionInput } from './actions';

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

export default async function DatabasePage() {
  if (await isInstalled()) {
    redirect('/install/locked');
  }

  const state = await readInstallState();
  if (!state) {
    redirect('/install');
  }

  const dict = await getDictionary(defaultLocale);
  const t = dict.install.database;

  async function saveDatabase(formData: FormData) {
    'use server';
    const current = await readInstallState();
    if (!current) {
      redirect('/install');
    }

    const provider = formData.get('provider');
    const type =
      provider === 'mysql' ? 'mysql' : provider === 'postgresql' ? 'postgresql' : 'sqlite';

    const url = buildConnectionString({
      provider: type,
      database: type === 'sqlite' ? String(formData.get('path')) : String(formData.get('name')),
      host: formData.get('host') ? String(formData.get('host')) : undefined,
      port: formData.get('port') ? Number.parseInt(String(formData.get('port')), 10) : undefined,
      user: formData.get('user') ? String(formData.get('user')) : undefined,
      password: formData.get('password') ? String(formData.get('password')) : undefined,
      schema: formData.get('schema') ? String(formData.get('schema')) : undefined,
      ssl: formData.get('ssl') === 'on',
    });

    await writeInstallState({
      ...current,
      database: { provider: type, url },
      step: 'account',
      updatedAt: new Date().toISOString(),
    });
    redirect('/install/account');
  }

  async function handleTest(input: TestConnectionInput) {
    return testConnectionAction(input);
  }

  return (
    <div className="space-y-6">
      <StepIndicator
        steps={STEP_ORDER.map((key) => ({ key, label: dict.install.steps[key] }))}
        current={1}
      />
      <div className="rounded-lg border border-border-subtle bg-surface-raised px-6 py-6">
        <h1 className="text-lg font-semibold text-text-primary">{t.title}</h1>
        <p className="mt-1 mb-6 text-sm text-text-secondary">{t.description}</p>
        <DatabaseForm
          action={saveDatabase}
          onTest={async (payload) => handleTest(payload as unknown as TestConnectionInput)}
          providers={[
            { value: 'sqlite', label: t.sqlite, description: t.sqliteDescription },
            { value: 'postgresql', label: t.postgresql, description: t.postgresqlDescription },
            { value: 'mysql', label: t.mysql, description: t.mysqlDescription },
          ]}
          labels={{
            path: t.path,
            host: t.host,
            port: t.port,
            name: t.name,
            user: t.user,
            password: t.password,
            schema: t.schema,
            ssl: t.ssl,
            test: t.test,
            testing: t.testing,
            success: t.success,
          }}
        />
      </div>
    </div>
  );
}

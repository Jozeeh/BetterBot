import { redirect } from 'next/navigation';
import { Alert, Button, Card } from '@betterbot/ui';
import { defaultLocale, getDictionary } from '@betterbot/i18n';
import { checkRequirements, allPassed } from '@/lib/install/requirements';
import { isInstalled, readInstallState, startInstallState } from '@/lib/install/state';
import { StepIndicator } from './steps';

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

export default async function RequirementsPage() {
  if (await isInstalled()) {
    redirect('/install/locked');
  }

  const state = await readInstallState();
  if (state && state.step !== 'language') {
    redirect(`/install/${state.step}`);
  }

  const dict = await getDictionary(defaultLocale);
  const checks = await checkRequirements();
  const ready = allPassed(checks);

  async function continueAction() {
    'use server';
    await startInstallState();
    redirect('/install/language');
  }

  return (
    <div className="space-y-6">
      <StepIndicator
        steps={STEP_ORDER.map((key) => ({ key, label: dict.install.steps[key] }))}
        current={0}
      />
      <Card title={dict.install.requirements.title} description={dict.install.requirements.description}>
        <ul className="divide-y divide-border-subtle">
          {checks.map((check) => (
            <li key={check.key} className="flex items-start justify-between gap-4 py-3">
              <div>
                <p className="text-sm font-medium text-text-primary">
                  {check.key === 'node'
                    ? dict.install.requirements.node
                    : check.key === 'dataDirectory'
                      ? dict.install.requirements.permissions
                      : dict.install.requirements.permissions}
                </p>
                <p className="mt-0.5 font-mono text-xs text-text-muted">{check.detail}</p>
              </div>
              <span
                className={
                  check.passed
                    ? 'mt-0.5 rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-medium text-success'
                    : 'mt-0.5 rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-medium text-danger'
                }
              >
                {check.passed
                  ? dict.install.requirements.passed
                  : dict.install.requirements.failed}
              </span>
            </li>
          ))}
        </ul>

        {!ready && (
          <div className="mt-4">
            <Alert variant="danger">
              Algunos requisitos no se cumplen. Corrígelos antes de continuar con la instalación.
            </Alert>
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between">
        <a
          href="/install"
          className="text-sm text-text-secondary transition-colors hover:text-text-primary"
        >
          {dict.install.requirements.recheck}
        </a>
        <form action={continueAction}>
          <Button type="submit" disabled={!ready} size="lg">
            {dict.common.continue}
          </Button>
        </form>
      </div>
    </div>
  );
}

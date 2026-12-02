import { redirect } from 'next/navigation';
import { defaultLocale, getDictionary } from '@betterbot/i18n';
import { isInstalled, readInstallState, writeInstallState } from '@/lib/install/state';
import { StepIndicator } from '../steps';
import { LanguageForm } from './language-form';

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

export default async function LanguagePage() {
  if (await isInstalled()) {
    redirect('/install/locked');
  }

  const state = await readInstallState();
  if (!state) {
    redirect('/install');
  }

  const dict = await getDictionary(defaultLocale);

  async function selectLanguage(formData: FormData) {
    'use server';
    const raw = formData.get('language');
    const language = raw === 'en' ? 'en' : 'es';
    const current = await readInstallState();
    if (!current) {
      redirect('/install');
    }
    await writeInstallState({
      ...current,
      language,
      step: 'database',
      updatedAt: new Date().toISOString(),
    });
    redirect('/install/database');
  }

  return (
    <div className="space-y-6">
      <StepIndicator
        steps={STEP_ORDER.map((key) => ({ key, label: dict.install.steps[key] }))}
        current={0}
      />
      <div className="rounded-lg border border-border-subtle bg-surface-raised px-6 py-6">
        <h1 className="text-lg font-semibold text-text-primary">Idioma de la instancia</h1>
        <p className="mt-1 mb-6 text-sm text-text-secondary">
          Elige el idioma predeterminado de la interfaz. Podrás cambiarlo después.
        </p>
        <LanguageForm action={selectLanguage} />
      </div>
    </div>
  );
}

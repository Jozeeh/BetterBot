'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useEffect, useSyncExternalStore } from 'react';
import {
  applyTheme,
  readThemePreference,
  resolveTheme,
  saveThemePreference,
  type ThemePreference,
} from '@/lib/theme';

const THEME_CHANGE_EVENT = 'betterbot-theme-change';

function subscribeThemePreference(onStoreChange: () => void): () => void {
  window.addEventListener('storage', onStoreChange);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener('storage', onStoreChange);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
  };
}

function getServerPreference(): ThemePreference | null {
  return null;
}

const options: Array<{
  value: ThemePreference;
  label: string;
  icon: typeof Sun;
}> = [
  { value: 'system', label: 'Tema del sistema', icon: Monitor },
  { value: 'light', label: 'Tema claro', icon: Sun },
  { value: 'dark', label: 'Tema oscuro', icon: Moon },
];

const darkQuery = '(prefers-color-scheme: dark)';

export function ThemeToggle() {
  const preference = useSyncExternalStore(
    subscribeThemePreference,
    readThemePreference,
    getServerPreference,
  );

  useEffect(() => {
    if (!preference) {
      return;
    }

    const media = window.matchMedia(darkQuery);
    const sync = () => applyTheme(resolveTheme(preference, media.matches));
    sync();

    if (preference !== 'system') {
      return;
    }

    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [preference]);

  function choose(next: ThemePreference) {
    saveThemePreference(next);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    applyTheme(resolveTheme(next, window.matchMedia(darkQuery).matches));
  }

  return (
    <div
      role="group"
      aria-label="Selector de tema"
      className="inline-flex items-center gap-0.5 rounded-md border border-border-subtle bg-surface p-0.5"
    >
      {options.map((option) => {
        const Icon = option.icon;
        const active = preference === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => choose(option.value)}
            aria-label={option.label}
            aria-pressed={active}
            title={option.label}
            className={[
              'flex size-7 items-center justify-center rounded-sm transition-colors',
              active
                ? 'bg-accent-soft text-text-primary'
                : 'text-text-muted hover:bg-surface-overlay hover:text-text-primary',
            ].join(' ')}
          >
            <Icon size={14} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

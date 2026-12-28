import type { ReactNode } from 'react';
import { ThemeToggle } from '@/components/theme-toggle';

export default function InstallLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <header className="border-b border-border-subtle bg-surface-raised px-6 py-4">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-md bg-accent text-sm font-bold text-white">
              BB
            </span>
            <span className="text-sm font-semibold tracking-tight text-text-primary">
              BetterBot
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs uppercase tracking-widest text-text-muted">Instalación</span>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-10">{children}</main>
    </div>
  );
}

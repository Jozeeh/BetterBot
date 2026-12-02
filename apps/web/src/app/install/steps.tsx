'use client';

import type { ReactNode } from 'react';

export interface InstallStepItem {
  key: string;
  label: string;
}

export function StepIndicator({
  steps,
  current,
}: {
  steps: InstallStepItem[];
  current: number;
}) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-xs">
      {steps.map((step, index) => {
        const state = index < current ? 'done' : index === current ? 'current' : 'pending';
        return (
          <li key={step.key} className="flex items-center gap-2">
            <span
              className={[
                'flex size-6 items-center justify-center rounded-full text-[11px] font-semibold',
                state === 'done'
                  ? 'bg-success text-white'
                  : state === 'current'
                    ? 'bg-accent text-white'
                    : 'bg-surface-overlay text-text-muted',
              ].join(' ')}
            >
              {index + 1}
            </span>
            <span
              className={
                state === 'current'
                  ? 'font-medium text-text-primary'
                  : 'text-text-muted'
              }
            >
              {step.label}
            </span>
            {index < steps.length - 1 && <span className="text-border-strong">—</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function InstallShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border-subtle bg-surface-raised">
      <div className="border-b border-border-subtle px-6 py-5">
        <h1 className="text-lg font-semibold text-text-primary">{title}</h1>
        {description && <p className="mt-1 text-sm text-text-secondary">{description}</p>}
      </div>
      <div className="px-6 py-6">{children}</div>
      {footer && (
        <div className="flex items-center justify-end gap-3 border-t border-border-subtle px-6 py-4">
          {footer}
        </div>
      )}
    </div>
  );
}

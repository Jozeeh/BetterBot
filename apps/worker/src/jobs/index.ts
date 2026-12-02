import { prisma } from '@betterbot/db/client';
import { auditPrune } from './audit-prune';
import type { JobHandler } from '../types';

const handlers = new Map<string, JobHandler>([[auditPrune.kind, auditPrune]]);

export function getHandler(kind: string): JobHandler | undefined {
  return handlers.get(kind);
}

export function registeredKinds(): string[] {
  return [...handlers.keys()];
}

/**
 * Registra los trabajos periódicos que mantiene la instancia. Es idempotente:
 * si ya existe un trabajo pendiente del mismo tipo, no se duplica.
 */
export async function ensureScheduledJobs(): Promise<void> {
  const existing = await prisma.job.findFirst({
    where: { kind: 'audit.prune', completedAt: null },
  });

  if (!existing) {
    await prisma.job.create({
      data: {
        kind: 'audit.prune',
        payload: { days: 180 },
        runAt: new Date(Date.now() + 60 * 1000),
      },
    });
  }
}

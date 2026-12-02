import { prisma } from '@betterbot/db/client';
import { auditPrune } from './audit-prune';
import { autopurgeTick } from './autopurge';
import { timedRoleJob, expirySweep } from './roles';
import { moderationExpire } from './moderation';
import type { JobHandler } from '../types';

const handlers = new Map<string, JobHandler>([
  [auditPrune.kind, auditPrune],
  [autopurgeTick.kind, autopurgeTick],
  [timedRoleJob.kind, timedRoleJob],
  [expirySweep.kind, expirySweep],
  [moderationExpire.kind, moderationExpire],
]);

export function getHandler(kind: string): JobHandler | undefined {
  return handlers.get(kind);
}

export function registeredKinds(): string[] {
  return [...handlers.keys()];
}

const SCHEDULED = [
  { kind: 'audit.prune', payload: { days: 180 }, intervalMs: 24 * 60 * 60 * 1000 },
  { kind: 'autopurge.tick', payload: {}, intervalMs: 60 * 1000 },
  { kind: 'roles.sweep', payload: {}, intervalMs: 30 * 1000 },
  { kind: 'moderation.expire', payload: {}, intervalMs: 60 * 1000 },
];

/**
 * Registra los trabajos periódicos de la instancia. Es idempotente: si ya hay
 * un trabajo del mismo tipo pendiente, no se duplica.
 */
export async function ensureScheduledJobs(): Promise<void> {
  for (const entry of SCHEDULED) {
    const existing = await prisma.job.findFirst({
      where: { kind: entry.kind, completedAt: null },
    });

    if (!existing) {
      await prisma.job.create({
        data: {
          kind: entry.kind,
          payload: entry.payload,
          runAt: new Date(Date.now() + 30 * 1000),
        },
      });
    }
  }
}

export async function rescheduleRecurring(): Promise<void> {
  for (const entry of SCHEDULED) {
    const existing = await prisma.job.findFirst({
      where: { kind: entry.kind, completedAt: null },
    });

    if (existing) {
      continue;
    }

    await prisma.job.create({
      data: {
        kind: entry.kind,
        payload: entry.payload,
        runAt: new Date(Date.now() + entry.intervalMs),
      },
    });
  }
}

export { SCHEDULED };

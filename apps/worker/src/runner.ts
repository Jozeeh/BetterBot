import { randomUUID } from 'node:crypto';
import { prisma } from '@betterbot/db/client';
import { getHandler, rescheduleRecurring } from './jobs/index';
import { BOT_ONLY_JOB_KINDS, isBotOnlyJob } from '@betterbot/core';
import { logger } from './logger';

const LOCK_TIMEOUT_MS = 5 * 60 * 1000;
const POLL_INTERVAL_MS = 5 * 1000;

/**
 * Ejecuta trabajos de la cola persistida en la base de datos. El bloqueo es por
 * registro, de modo que varios procesos pueden consumir la misma cola sin
 * ejecutar dos veces el mismo trabajo.
 */
export class JobRunner {
  readonly id = randomUUID();
  private running = false;
  private timer?: NodeJS.Timeout;

  async start(): Promise<void> {
    this.running = true;
    logger.info('Worker iniciado', { workerId: this.id });
    await this.tick();
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  private schedule(): void {
    if (!this.running) {
      return;
    }
    this.timer = setTimeout(() => {
      void this.tick();
    }, POLL_INTERVAL_MS);
  }

  private async tick(): Promise<void> {
    try {
      await this.releaseStaleLocks();
      await this.processBatch();
    } catch (error) {
      logger.error('Error en el ciclo del worker', {
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      this.schedule();
    }
  }

  private async releaseStaleLocks(): Promise<void> {
    const threshold = new Date(Date.now() - LOCK_TIMEOUT_MS);
    await prisma.job.updateMany({
      where: { lockedAt: { lt: threshold }, completedAt: null },
      data: { lockedAt: null, lockedBy: null },
    });
  }

  private async processBatch(): Promise<void> {
    const due = await prisma.job.findMany({
      where: {
        runAt: { lte: new Date() },
        lockedAt: null,
        completedAt: null,
        kind: { notIn: [...BOT_ONLY_JOB_KINDS] },
      },
      orderBy: [{ priority: 'desc' }, { runAt: 'asc' }],
      take: 10,
    });

    for (const job of due) {
      const claimed = await prisma.job.updateMany({
        where: { id: job.id, lockedAt: null, completedAt: null },
        data: { lockedAt: new Date(), lockedBy: this.id },
      });

      if (claimed.count === 0) {
        continue;
      }

      await this.execute(
        job.id,
        job.kind,
        (job.payload ?? {}) as Record<string, unknown>,
        job.attempts,
        job.maxAttempts,
      );
    }
  }

  private async execute(
    id: string,
    kind: string,
    payload: Record<string, unknown>,
    attempts: number,
    maxAttempts: number,
  ): Promise<void> {
    const handler = getHandler(kind);

    if (!handler) {
      // Un trabajo exclusivo del bot no debe quedarse bloqueado por el worker.
      if (isBotOnlyJob(kind)) {
        await prisma.job.update({
          where: { id },
          data: { lockedAt: null, lockedBy: null },
        });
        return;
      }

      logger.warn('Trabajo sin manejador registrado', { kind, jobId: id });
      await prisma.job.update({
        where: { id },
        data: { completedAt: new Date(), lastError: `Sin manejador para ${kind}` },
      });
      return;
    }

    try {
      await handler.run(payload, { workerId: this.id, now: new Date() });
      await prisma.job.update({
        where: { id },
        data: { completedAt: new Date(), lockedAt: null, lockedBy: null },
      });
      await rescheduleRecurring();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const nextAttempt = attempts + 1;
      const failed = nextAttempt >= maxAttempts;

      logger.error('Trabajo fallido', { kind, jobId: id, attempt: nextAttempt, error: message });

      await prisma.job.update({
        where: { id },
        data: {
          attempts: nextAttempt,
          lastError: message,
          lockedAt: null,
          lockedBy: null,
          completedAt: failed ? new Date() : null,
          runAt: failed ? undefined : new Date(Date.now() + 30_000 * nextAttempt),
        },
      });
    }
  }
}

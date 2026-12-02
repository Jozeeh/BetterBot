import { prisma } from '@betterbot/db/client';
import type { JobHandler } from '../types';

/**
 * Elimina registros de auditoría antiguos según la retención configurada en la
 * instancia. La retención por defecto es de 180 días.
 */
export const auditPrune: JobHandler = {
  kind: 'audit.prune',
  async run(payload) {
    const days = Number(payload.days ?? 180);
    if (!Number.isFinite(days) || days <= 0) {
      return;
    }

    const threshold = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const result = await prisma.auditLog.deleteMany({
      where: { createdAt: { lt: threshold } },
    });

    if (result.count > 0) {
      process.stdout.write(
        `${JSON.stringify({
          level: 'info',
          message: 'Auditoría depurada',
          removed: result.count,
          days,
        })}\n`,
      );
    }
  },
};

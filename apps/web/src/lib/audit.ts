import { prisma } from '@betterbot/db/client';

export interface AuditInput {
  userId?: string;
  botId?: string;
  guildId?: string;
  action: string;
  target?: string;
  before?: unknown;
  after?: unknown;
  ip?: string;
  userAgent?: string;
}

/**
 * Registra una acción del panel. Nunca lanza: un fallo de auditoría no debe
 * impedir que la operación principal se complete.
 */
export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.userId ?? null,
        botId: input.botId ?? null,
        guildId: input.guildId ?? null,
        action: input.action,
        target: input.target ?? null,
        before: (input.before ?? null) as never,
        after: (input.after ?? null) as never,
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
      },
    });
  } catch {
    // La auditoría es secundaria respecto a la operación.
  }
}

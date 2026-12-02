import { prisma } from '@betterbot/db/client';
import type { JobHandler } from '../types';

/**
 * Aplica un rol programado a un miembro. Si el miembro ya no está en el
 * servidor, el trabajo termina sin error.
 */
export const timedRoleJob: JobHandler = {
  kind: 'roles.timed',
  async run(payload) {
    const guildDiscordId = String(payload.guildId ?? '');
    const userId = String(payload.userId ?? '');
    const roleId = String(payload.roleId ?? '');

    if (!guildDiscordId || !userId || !roleId) {
      return;
    }

    await prisma.job.create({
      data: {
        kind: 'roles.apply',
        payload: { guildId: guildDiscordId, userId, roleId, operation: 'add' },
        runAt: new Date(),
      },
    });
  },
};

/**
 * Elimina los roles temporales vencidos. El bot aplica la retirada real; aquí se
 * preparan los trabajos correspondientes.
 */
export const expirySweep: JobHandler = {
  kind: 'roles.sweep',
  async run() {
    const now = new Date();

    const expired = await prisma.tempRole.findMany({
      where: { expiresAt: { lte: now } },
      take: 100,
    });

    for (const entry of expired) {
      const guild = await prisma.guild.findUnique({
        where: { id: entry.guildId },
        select: { discordId: true },
      });

      if (!guild) {
        continue;
      }

      await prisma.job.create({
        data: {
          kind: 'roles.apply',
          payload: {
            guildId: guild.discordId,
            userId: entry.userId,
            roleId: entry.roleId,
            operation: 'remove',
          },
          runAt: now,
        },
      });

      await prisma.tempRole.delete({ where: { id: entry.id } });
    }

    if (expired.length > 0) {
      process.stdout.write(
        `${JSON.stringify({ level: 'info', message: 'Roles temporales vencidos', count: expired.length })}\n`,
      );
    }
  },
};

'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { validateRank } from '@betterbot/discord';

export async function saveRank(
  botId: string,
  guildDiscordId: string,
  input: { id?: string; name: string; roleId: string; position: number },
): Promise<{ ok: boolean; error?: string; issues?: string[] }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const existing = await prisma.rank.findMany({
    where: { botId, guildId: guild.id },
    select: { name: true, id: true },
  });

  const issues = validateRank({
    name: input.name,
    roleId: input.roleId,
    position: input.position,
    existingNames: existing.filter((entry) => entry.id !== input.id).map((entry) => entry.name),
  });

  if (issues.length > 0) {
    return { ok: false, error: 'Revisa los datos del rango', issues };
  }

  const name = input.name.trim().toLowerCase();

  if (input.id) {
    const updated = await prisma.rank.updateMany({
      where: { id: input.id, botId, guildId: guild.id },
      data: { name, roleId: input.roleId.trim(), position: input.position },
    });
    if (updated.count === 0) {
      return { ok: false, error: 'El rango no existe en este servidor' };
    }
  } else {
    await prisma.rank.create({
      data: {
        botId,
        guildId: guild.id,
        name,
        roleId: input.roleId.trim(),
        position: input.position,
      },
    });
  }

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: input.id ? 'rank.update' : 'rank.create',
    target: name,
    after: { position: input.position, roleId: input.roleId },
  });

  return { ok: true };
}

export async function deleteRank(
  botId: string,
  guildDiscordId: string,
  id: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.rank.deleteMany({ where: { id, botId, guildId: guild.id } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'rank.delete',
    target: id,
  });

  return { ok: true };
}

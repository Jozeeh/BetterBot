'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@betterbot/db/client';
import { invalidateModuleCache, isAlwaysEnabled, isGuildModuleKey } from '@betterbot/db/modules';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';

/**
 * Activa o desactiva un módulo en un servidor. Solo cambia el indicador
 * `enabled`: la configuración guardada se conserva para recuperarla al
 * reactivar el módulo.
 */
export async function setModuleEnabled(
  botId: string,
  guildDiscordId: string,
  module: string,
  enabled: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  if (!isGuildModuleKey(module)) {
    return { ok: false, error: 'El módulo no existe' };
  }
  if (isAlwaysEnabled(module)) {
    return { ok: false, error: 'Este módulo está siempre activo' };
  }
  if (typeof enabled !== 'boolean') {
    return { ok: false, error: 'El estado no es válido' };
  }

  const previous = await prisma.moduleSetting.findUnique({
    where: { guildId_module: { guildId: guild.id, module } },
    select: { enabled: true },
  });

  await prisma.moduleSetting.upsert({
    where: { guildId_module: { guildId: guild.id, module } },
    update: { enabled },
    create: { botId, guildId: guild.id, module, enabled },
  });

  invalidateModuleCache(botId, guild.discordId);

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: enabled ? 'module.enable' : 'module.disable',
    target: module,
    before: { enabled: previous?.enabled ?? false },
    after: { enabled },
  });

  revalidatePath(`/dashboard/${botId}/g/${guildDiscordId}`, 'layout');

  return { ok: true };
}

'use server';

import { redirect } from 'next/navigation';
import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { serializePunishments } from '@betterbot/discord';
import { sanitizeAutomodRules } from '@/lib/forms';

export async function saveAutomod(
  botId: string,
  guildDiscordId: string,
  raw: string,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Formato de configuración no válido' };
  }

  const sanitized = sanitizeAutomodRules(decoded);
  if (!sanitized.ok) {
    return { ok: false, error: sanitized.error };
  }

  for (const entry of sanitized.rules) {
    const data = {
      enabled: entry.enabled,
      rate: entry.threshold,
      per: entry.window,
      punishment: serializePunishments(entry.punishments),
    };

    // Los canales de la regla mediaOnly los gestiona el formulario de canales
    // especiales, así que aquí no se sobrescriben.
    await prisma.automodRule.upsert({
      where: { guildId_rule: { guildId: guild.id, rule: entry.rule } },
      update: data,
      create: {
        botId,
        guildId: guild.id,
        rule: entry.rule,
        ...data,
        config: (entry.rule === 'mediaOnly' ? { channels: [] } : undefined) as never,
      },
    });

    await prisma.automodFilter.deleteMany({
      where: { botId, guildId: guild.id, rule: entry.rule, kind: 'value' },
    });

    for (const value of entry.values) {
      await prisma.automodFilter.create({
        data: { botId, guildId: guild.id, rule: entry.rule, kind: 'value', value },
      });
    }
  }

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'automod.update',
    target: guild.discordId,
    after: sanitized.rules,
  });

  return { ok: true };
}

export async function redirectToAutomod(botId: string, guildDiscordId: string): Promise<void> {
  redirect(`/dashboard/${botId}/g/${guildDiscordId}/automod?saved=1`);
}

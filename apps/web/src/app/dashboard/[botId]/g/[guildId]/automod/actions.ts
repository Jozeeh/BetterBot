'use server';

import { redirect } from 'next/navigation';
import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { isPunishmentType, serializePunishments, type Punishment } from '@betterbot/discord';

interface RuleInput {
  rule: string;
  enabled: boolean;
  threshold?: number;
  window?: number;
  values?: string[];
  punishments: Punishment[];
  channels?: string[];
}

export async function saveAutomod(
  botId: string,
  guildDiscordId: string,
  raw: string,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  let parsed: RuleInput[] = [];
  try {
    const decoded: unknown = JSON.parse(raw);
    if (!Array.isArray(decoded)) {
      return { ok: false, error: 'Formato de configuración no válido' };
    }
    parsed = decoded as RuleInput[];
  } catch {
    return { ok: false, error: 'Formato de configuración no válido' };
  }

  for (const entry of parsed) {
    if (typeof entry.rule !== 'string' || entry.rule.length === 0) {
      continue;
    }

    const punishments = entry.punishments.filter((punishment) => isPunishmentType(punishment.type));

    const config = entry.rule === 'mediaOnly' ? { channels: entry.channels ?? [] } : undefined;

    await prisma.automodRule.upsert({
      where: { guildId_rule: { guildId: guild.id, rule: entry.rule } },
      update: {
        enabled: entry.enabled,
        rate: entry.threshold ?? null,
        per: entry.window ?? null,
        punishment: serializePunishments(punishments),
        config: config as never,
      },
      create: {
        botId,
        guildId: guild.id,
        rule: entry.rule,
        enabled: entry.enabled,
        rate: entry.threshold ?? null,
        per: entry.window ?? null,
        punishment: serializePunishments(punishments),
        config: config as never,
      },
    });

    await prisma.automodFilter.deleteMany({
      where: { botId, guildId: guild.id, rule: entry.rule },
    });

    const values = (entry.values ?? [])
      .map((value) => String(value).trim())
      .filter((value) => value.length > 0);

    for (const value of values) {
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
    after: parsed,
  });

  return { ok: true };
}

export async function redirectToAutomod(botId: string, guildDiscordId: string): Promise<void> {
  redirect(`/dashboard/${botId}/g/${guildDiscordId}/automod?saved=1`);
}

import { redirect } from 'next/navigation';
import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { isPunishmentType, type Punishment } from '@betterbot/discord';
import { AutomodForm, type AutomodRuleState } from './automod-form';
import { AutomodChannelsForm } from './automod-channels-form';
import { ModuleNotice } from '../module-notice';

export default async function AutomodPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const [rules, filters, honeypots] = await Promise.all([
    prisma.automodRule.findMany({ where: { botId, guildId: guild.id } }),
    prisma.automodFilter.findMany({ where: { botId, guildId: guild.id } }),
    prisma.automodHoneypot.findMany({ where: { botId, guildId: guild.id } }),
  ]);

  const states: AutomodRuleState[] = rules.map((rule) => {
    const config = (rule.config ?? {}) as { channels?: string[] };
    let punishments: Punishment[] = [];
    try {
      const parsed: unknown = JSON.parse(rule.punishment);
      if (Array.isArray(parsed)) {
        punishments = parsed.filter(
          (entry): entry is Punishment =>
            typeof entry === 'object' &&
            entry !== null &&
            'type' in entry &&
            typeof (entry as Punishment).type === 'string' &&
            isPunishmentType((entry as Punishment).type),
        );
      }
    } catch {
      punishments = [];
    }

    return {
      rule: rule.rule,
      enabled: rule.enabled,
      threshold: rule.rate ?? undefined,
      window: rule.per ?? undefined,
      values: filters.filter((filter) => filter.rule === rule.rule).map((filter) => filter.value),
      punishments,
      channels: config.channels ?? [],
    };
  });

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <h1 className="mb-1 text-xl font-semibold text-text-primary">Automod</h1>
      <p className="mb-6 text-sm text-text-secondary">
        Reglas automáticas de moderación para {guild.name}.
      </p>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="automod"
      />
      <AutomodChannelsForm
        botId={botId}
        guildDiscordId={guildId}
        initial={{
          honeypotChannels: honeypots.map((entry) => entry.channelId).join(', '),
          mediaOnlyChannels:
            (
              (rules.find((rule) => rule.rule === 'mediaOnly')?.config ?? {}) as {
                channels?: string[];
              }
            ).channels?.join(', ') ?? '',
          honeypotPunishment: (() => {
            try {
              const parsed: unknown = JSON.parse(honeypots[0]?.punishment ?? '[]');
              return Array.isArray(parsed) && parsed[0] && typeof parsed[0] === 'object'
                ? String((parsed[0] as { type?: string }).type ?? 'delete')
                : 'delete';
            } catch {
              return 'delete';
            }
          })(),
        }}
      />

      <AutomodForm
        botId={botId}
        guildDiscordId={guildId}
        initialStates={states}
        honeypotCount={honeypots.length}
      />
    </main>
  );
}

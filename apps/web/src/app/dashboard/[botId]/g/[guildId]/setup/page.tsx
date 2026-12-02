import { redirect } from 'next/navigation';
import { prisma } from '@betterbot/db/client';
import { requireGuildAccess, requireGuildWrite } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { invalidateModuleCache } from '@betterbot/db/modules';
import { SetupForm } from './setup-form';

function normalizeChannel(value: FormDataEntryValue | null): string | null {
  const raw = String(value ?? '').trim();
  return /^\d{5,25}$/.test(raw) ? raw : null;
}

export default async function SetupPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const [greeting, logConfig, settings] = await Promise.all([
    prisma.greetingConfig.findUnique({ where: { guildId: guild.id } }),
    prisma.logConfig.findUnique({ where: { guildId: guild.id } }),
    prisma.moduleSetting.findMany({ where: { guildId: guild.id } }),
  ]);

  const suggestions = settings.find((setting) => setting.module === 'suggestions');
  const suggestionsConfig = (suggestions?.config ?? {}) as { channelId?: string };

  async function saveSetup(formData: FormData) {
    'use server';
    const { user } = await requireGuildWrite(botId, guildId);

    const welcomeChannel = normalizeChannel(formData.get('welcomeChannel'));
    const farewellChannel = normalizeChannel(formData.get('farewellChannel'));
    const logChannel = normalizeChannel(formData.get('logChannel'));
    const suggestionsChannel = normalizeChannel(formData.get('suggestionsChannel'));

    const enableLogging = formData.get('enableLogging') === 'on';
    const enableWelcome = formData.get('enableWelcome') === 'on';
    const enableSuggestions = formData.get('enableSuggestions') === 'on';

    await prisma.greetingConfig.upsert({
      where: { guildId: guild.id },
      update: { welcomeChannel, farewellChannel },
      create: { botId, guildId: guild.id, welcomeChannel, farewellChannel },
    });

    await prisma.logConfig.upsert({
      where: { guildId: guild.id },
      update: { channelId: logChannel },
      create: { botId, guildId: guild.id, channelId: logChannel },
    });

    const modules: Array<{ module: string; enabled: boolean; config: unknown }> = [
      { module: 'logging', enabled: enableLogging, config: { channelId: logChannel } },
      { module: 'welcome', enabled: enableWelcome, config: { welcomeChannel, farewellChannel } },
      {
        module: 'suggestions',
        enabled: enableSuggestions,
        config: { channelId: suggestionsChannel },
      },
    ];

    const current = await prisma.moduleSetting.findMany({
      where: { guildId: guild.id, module: { in: modules.map((entry) => entry.module) } },
      select: { module: true, config: true },
    });

    for (const entry of modules) {
      // Se combinan con la configuración existente para no perder los ajustes
      // que solo se editan en la página de cada módulo.
      const previous = current.find((item) => item.module === entry.module)?.config;
      const merged = {
        ...(previous && typeof previous === 'object' && !Array.isArray(previous) ? previous : {}),
        ...(entry.config as Record<string, unknown>),
      };

      await prisma.moduleSetting.upsert({
        where: { guildId_module: { guildId: guild.id, module: entry.module } },
        update: { enabled: entry.enabled, config: merged as never },
        create: {
          botId,
          guildId: guild.id,
          module: entry.module,
          enabled: entry.enabled,
          config: entry.config as never,
        },
      });
    }

    invalidateModuleCache(botId, guild.discordId);

    await recordAudit({
      userId: user.id,
      botId,
      guildId: guild.id,
      action: 'guild.setup',
      target: guild.discordId,
      after: {
        welcomeChannel,
        farewellChannel,
        logChannel,
        suggestionsChannel,
        enableLogging,
        enableWelcome,
        enableSuggestions,
      },
    });

    redirect(`/dashboard/${botId}/g/${guildId}`);
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="mb-1 text-xl font-semibold text-text-primary">Configuración rápida</h1>
      <p className="mb-6 text-sm text-text-secondary">
        Ajusta los canales principales y activa los módulos básicos de {guild.name}.
      </p>
      <div className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <SetupForm
          action={saveSetup}
          initial={{
            welcomeChannel: greeting?.welcomeChannel ?? '',
            farewellChannel: greeting?.farewellChannel ?? '',
            logChannel: logConfig?.channelId ?? '',
            suggestionsChannel: suggestionsConfig.channelId ?? '',
            enableLogging: settings.find((item) => item.module === 'logging')?.enabled ?? false,
            enableWelcome: settings.find((item) => item.module === 'welcome')?.enabled ?? false,
            enableSuggestions:
              settings.find((item) => item.module === 'suggestions')?.enabled ?? false,
          }}
        />
      </div>
    </main>
  );
}

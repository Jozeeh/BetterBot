'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';

const ID_PATTERN = /^\d{5,25}$/;

function normalizeChannel(value: string): string | null {
  const trimmed = value.trim();
  return ID_PATTERN.test(trimmed) ? trimmed : null;
}

export interface GreetingInput {
  welcomeChannel: string;
  welcomeMessage: string;
  farewellChannel: string;
  farewellMessage: string;
  banMessage: string;
  joinDm: string;
  dmEnabled: boolean;
}

export async function saveGreetings(
  botId: string,
  guildDiscordId: string,
  input: GreetingInput,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const welcomeChannel = normalizeChannel(input.welcomeChannel);
  const farewellChannel = normalizeChannel(input.farewellChannel);

  const data = {
    welcomeChannel,
    welcomeMessage: input.welcomeMessage.trim() || null,
    farewellChannel,
    farewellMessage: input.farewellMessage.trim() || null,
    banMessage: input.banMessage.trim() || null,
    joinDm: input.joinDm.trim() || null,
    dmEnabled: input.dmEnabled,
  };

  await prisma.greetingConfig.upsert({
    where: { guildId: guild.id },
    update: data,
    create: { botId, guildId: guild.id, ...data },
  });

  const enabled = Boolean(welcomeChannel || farewellChannel);

  await prisma.moduleSetting.upsert({
    where: { guildId_module: { guildId: guild.id, module: 'welcome' } },
    update: { enabled, config: { welcomeChannel, farewellChannel } as never },
    create: {
      botId,
      guildId: guild.id,
      module: 'welcome',
      enabled,
      config: { welcomeChannel, farewellChannel } as never,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'greetings.update',
    target: guild.discordId,
    after: { welcomeChannel, farewellChannel, dmEnabled: input.dmEnabled },
  });

  return { ok: true };
}

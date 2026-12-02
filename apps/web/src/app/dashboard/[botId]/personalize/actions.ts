'use server';

import { prisma } from '@betterbot/db/client';
import { requireBotAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';

export async function updateBotProfile(
  botId: string,
  input: { name: string; description: string },
): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requireBotAccess(botId);

  const name = input.name.trim();
  if (name.length < 2 || name.length > 32) {
    return { ok: false, error: 'El nombre debe tener entre 2 y 32 caracteres' };
  }

  await prisma.bot.update({
    where: { id: botId },
    data: { name, description: input.description.trim() || null },
  });

  await recordAudit({
    userId: user.id,
    botId,
    action: 'bot.profile.update',
    target: botId,
    after: { name },
  });

  return { ok: true };
}

/**
 * Registra la intención de cambiar avatar o banner. La aplicación de la imagen
 * en Discord la realiza el proceso del bot, que es el único con sesión activa.
 */
export async function requestBotImage(
  botId: string,
  kind: 'avatar' | 'banner',
  url: string,
): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requireBotAccess(botId);

  const trimmed = url.trim();
  if (!/^https?:\/\/.+/.test(trimmed)) {
    return { ok: false, error: 'La dirección de la imagen no es válida' };
  }

  await prisma.job.create({
    data: {
      botId,
      kind: 'bot.image',
      payload: { botId, kind, url: trimmed },
      runAt: new Date(),
    },
  });

  await prisma.bot.update({
    where: { id: botId },
    data: kind === 'avatar' ? { avatarUrl: trimmed } : { bannerUrl: trimmed },
  });

  await recordAudit({
    userId: user.id,
    botId,
    action: `bot.${kind}.update`,
    target: botId,
    after: { url: trimmed },
  });

  return { ok: true };
}

/**
 * Tipos de trabajo que requieren una conexión activa con Discord y por tanto
 * solo puede ejecutar el proceso del bot. El worker los ignora para que no los
 * consuma sin poder completarlos.
 */
export const BOT_ONLY_JOB_KINDS = [
  'autopurge.channel',
  'roles.apply',
  'moderation.unban',
  'bot.image',
] as const;

export type BotOnlyJobKind = (typeof BOT_ONLY_JOB_KINDS)[number];

export function isBotOnlyJob(kind: string): boolean {
  return (BOT_ONLY_JOB_KINDS as readonly string[]).includes(kind);
}

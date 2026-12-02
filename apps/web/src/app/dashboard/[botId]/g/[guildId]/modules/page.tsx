import { prisma } from '@betterbot/db/client';
import { isAlwaysEnabled, isGuildModuleKey, type GuildModuleKey } from '@betterbot/db/modules';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { guildModules } from '@/app/dashboard/modules';
import { ModulesManager, type ModuleToggleEntry } from './modules-manager';

/** Qué deja de funcionar al desactivar cada módulo. */
const DESCRIPTIONS: Record<GuildModuleKey, string> = {
  logging: 'Registro de eventos en los canales configurados y comando /log.',
  moderation: 'Ban, kick, timeout, warns, purge, reportes e historial de casos.',
  automod: 'Reglas automáticas, canales trampa y canales solo multimedia.',
  'auto-purge': 'Borrado periódico de mensajes por canal.',
  roles:
    'Autoroles, roles pegados, roles programados y temporales; /autorole, /timedrole, /temprole y /roles.',
  ranks: 'Rangos autoasignables con /rank.',
  reactionroles: 'Asignación de roles al reaccionar a los mensajes configurados.',
  tags: 'Tags con /tag y con los prefijos del servidor, y respuestas automáticas por trigger.',
  embeds: 'Comando /embed y publicación de los embeds guardados en el panel.',
  welcome: 'Mensajes de entrada, despedida, baneo y mensaje privado de bienvenida.',
  starboard: 'Publicación de mensajes destacados por reacciones.',
  feeds: 'Feeds de rol y fuentes RSS, Reddit, YouTube y Twitch.',
  levels: 'Experiencia por mensaje, recompensas y comandos /nivel, /leaderboard y /level.',
  suggestions: 'Buzón de sugerencias con /suggest y sus votaciones.',
  polls: 'Encuestas con /poll y sus votaciones.',
  utilities: 'Mensajes fijados, destacados por palabra, sorteos y recordatorios.',
  voicelink: 'Roles por canal de voz, anuncio de cumpleaños y comando /voicelink.',
};

export default async function ModulesPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const settings = await prisma.moduleSetting.findMany({
    where: { botId, guildId: guild.id },
    select: { module: true, enabled: true, config: true },
  });

  const modules: ModuleToggleEntry[] = guildModules
    .filter((module) => isGuildModuleKey(module.key))
    .map((module) => {
      const key = module.key as GuildModuleKey;
      const setting = settings.find((item) => item.module === key);
      return {
        key,
        label: module.label,
        description: DESCRIPTIONS[key],
        href: module.href,
        enabled: setting?.enabled ?? false,
        alwaysOn: isAlwaysEnabled(key),
        configured: setting?.config !== null && setting?.config !== undefined,
      };
    });

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Módulos</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Elige qué módulos funcionan en {guild.name}.
        </p>
      </header>
      <ModulesManager botId={botId} guildDiscordId={guildId} modules={modules} />
    </main>
  );
}

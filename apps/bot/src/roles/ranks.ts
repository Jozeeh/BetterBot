import type { Guild, GuildMember, Role } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import {
  chunkMembers,
  effectiveRank,
  planBulkRole,
  planRankChange,
  type BulkMember,
  type BulkRoleTarget,
  type RankEntry,
} from '@betterbot/discord';
import { logger } from '../logger';

export interface RankResult {
  ok: boolean;
  message: string;
  added: string[];
  removed: string[];
}

async function loadRanks(botId: string, guildRecordId: string): Promise<RankEntry[]> {
  const ranks = await prisma.rank.findMany({
    where: { botId, guildId: guildRecordId },
    select: { name: true, roleId: true, position: true },
    orderBy: { position: 'desc' },
  });
  return ranks;
}

/** Aplica un rango respetando la jerarquía y retirando los inferiores. */
export async function assignRank(
  botId: string,
  guildRecordId: string,
  guild: Guild,
  member: GuildMember,
  rankName: string,
): Promise<RankResult> {
  const ranks = await loadRanks(botId, guildRecordId);

  if (ranks.length === 0) {
    return { ok: false, message: 'No hay rangos configurados.', added: [], removed: [] };
  }

  const currentRoleIds = [...member.roles.cache.keys()];
  const plan = planRankChange(ranks, currentRoleIds, rankName.toLowerCase());

  if (plan.ignored) {
    return {
      ok: false,
      message: plan.reason ?? 'No se puede aplicar el rango.',
      added: [],
      removed: [],
    };
  }

  const added: string[] = [];
  const removed: string[] = [];

  for (const entry of plan.remove) {
    const done = await member.roles.remove(entry.roleId, 'Cambio de rango').catch(() => null);
    if (done) {
      removed.push(entry.name);
    }
  }

  for (const entry of plan.add) {
    const done = await member.roles.add(entry.roleId, 'Cambio de rango').catch(() => null);
    if (done) {
      added.push(entry.name);
    }
  }

  if (added.length === 0) {
    return {
      ok: false,
      message: 'No se pudo aplicar el rango (revisa la jerarquía de roles del bot).',
      added,
      removed,
    };
  }

  return { ok: true, message: `Rango aplicado: ${added.join(', ')}.`, added, removed };
}

export interface BulkResult {
  ok: boolean;
  message: string;
  affected: number;
  skipped: number;
  unchanged: number;
}

/**
 * Aplica un cambio de rol a muchos miembros a la vez. El plan se calcula antes
 * de tocar Discord para respetar la jerarquía y evitar llamadas innecesarias.
 */
export async function bulkRoleChange(
  guild: Guild,
  options: {
    roleId: string;
    target: BulkRoleTarget;
    operation: 'add' | 'remove';
    requiredRoleId?: string;
  },
): Promise<BulkResult> {
  const role = await guild.roles.fetch(options.roleId).catch(() => null);
  if (!role) {
    return {
      ok: false,
      message: 'El rol no existe en el servidor.',
      affected: 0,
      skipped: 0,
      unchanged: 0,
    };
  }

  const me = guild.members.me;
  if (!me) {
    return {
      ok: false,
      message: 'El bot no está en el servidor.',
      affected: 0,
      skipped: 0,
      unchanged: 0,
    };
  }

  if (role.position >= me.roles.highest.position) {
    return {
      ok: false,
      message: 'El rol está por encima del bot y no se puede gestionar.',
      affected: 0,
      skipped: 0,
      unchanged: 0,
    };
  }

  const members = await guild.members.fetch();
  const snapshot: BulkMember[] = [...members.values()].map((member) => ({
    id: member.id,
    bot: member.user.bot,
    roleIds: [...member.roles.cache.keys()],
    highestRolePosition: member.roles.highest.position,
  }));

  const plan = planBulkRole({
    members: snapshot,
    target: options.target,
    roleId: options.roleId,
    operation: options.operation,
    botPosition: me.roles.highest.position,
    requiredRoleId: options.requiredRoleId,
  });

  let affected = 0;

  for (const batch of chunkMembers(plan.affected, 25)) {
    for (const memberId of batch) {
      const member = members.get(memberId);
      if (!member) {
        continue;
      }

      const done =
        options.operation === 'add'
          ? await member.roles.add(role, 'Gestión masiva').catch(() => null)
          : await member.roles.remove(role, 'Gestión masiva').catch(() => null);

      if (done) {
        affected += 1;
      }
    }
  }

  logger.info('Cambio masivo de roles', {
    roleId: options.roleId,
    operation: options.operation,
    affected,
    skipped: plan.skipped.length,
  });

  return {
    ok: affected > 0,
    message:
      affected > 0
        ? `${options.operation === 'add' ? 'Añadido' : 'Retirado'} el rol a ${affected} miembros. ` +
          `Omitidos por jerarquía: ${plan.skipped.length}.`
        : 'No había miembros a los que aplicar el cambio.',
    affected,
    skipped: plan.skipped.length,
    unchanged: plan.unchanged.length,
  };
}

export async function listRanks(botId: string, guildRecordId: string): Promise<RankEntry[]> {
  return loadRanks(botId, guildRecordId);
}

/** Rango efectivo de un miembro, usado por `/rank`. */
export async function memberRank(
  botId: string,
  guildRecordId: string,
  member: GuildMember,
): Promise<RankEntry | null> {
  const ranks = await loadRanks(botId, guildRecordId);
  return effectiveRank(ranks, [...member.roles.cache.keys()]);
}

/** Crea o actualiza un miembro del personal usando el rol como clave. */
export async function registerRankSelfRole(
  botId: string,
  guildRecordId: string,
  role: Role,
): Promise<{ ok: boolean; message: string }> {
  const existing = await prisma.rank.findFirst({
    where: { botId, guildId: guildRecordId, roleId: role.id },
  });

  if (existing) {
    return { ok: false, message: 'Ese rol ya está registrado como rango.' };
  }

  const count = await prisma.rank.count({ where: { botId, guildId: guildRecordId } });

  await prisma.rank.create({
    data: {
      botId,
      guildId: guildRecordId,
      name: role.name.toLowerCase().slice(0, 32),
      roleId: role.id,
      position: count + 1,
    },
  });

  return { ok: true, message: `Rango \`${role.name}\` registrado.` };
}

export type BulkRoleTarget = 'all' | 'humans' | 'bots' | 'in';

export interface BulkMember {
  id: string;
  bot: boolean;
  roleIds: string[];
  /** Posición del rol más alto del miembro, para respetar la jerarquía. */
  highestRolePosition: number;
}

export interface BulkRolePlan {
  /** Miembros que recibirán o perderán el rol. */
  affected: string[];
  /** Miembros que se omiten por jerarquía de roles. */
  skipped: string[];
  /** Miembros que ya estaban en el estado deseado. */
  unchanged: string[];
}

/**
 * Selecciona los miembros sobre los que aplicar un cambio masivo de rol.
 *
 * `botPosition` es la posición del rol del bot; un miembro solo es modificable si
 * su rol más alto está por debajo, que es la regla que aplica Discord.
 */
export function planBulkRole(input: {
  members: BulkMember[];
  target: BulkRoleTarget;
  roleId: string;
  operation: 'add' | 'remove';
  botPosition: number;
  /** Canal cuyo requisito de rol se usa con el objetivo `in`. */
  requiredRoleId?: string;
}): BulkRolePlan {
  const affected: string[] = [];
  const skipped: string[] = [];
  const unchanged: string[] = [];

  for (const member of input.members) {
    if (input.target === 'humans' && member.bot) {
      continue;
    }
    if (input.target === 'bots' && !member.bot) {
      continue;
    }
    if (input.target === 'in') {
      if (!input.requiredRoleId || !member.roleIds.includes(input.requiredRoleId)) {
        continue;
      }
    }

    // El propietario del servidor y los roles superiores no se pueden tocar.
    if (member.highestRolePosition >= input.botPosition) {
      skipped.push(member.id);
      continue;
    }

    const hasRole = member.roleIds.includes(input.roleId);

    if (input.operation === 'add' && hasRole) {
      unchanged.push(member.id);
      continue;
    }
    if (input.operation === 'remove' && !hasRole) {
      unchanged.push(member.id);
      continue;
    }

    affected.push(member.id);
  }

  return { affected, skipped, unchanged };
}

/** Lotes para respetar el límite de la API de Discord al modificar roles. */
export function chunkMembers(members: string[], size = 50): string[][] {
  if (size <= 0) {
    return [members];
  }
  const batches: string[][] = [];
  for (let index = 0; index < members.length; index += size) {
    batches.push(members.slice(index, index + size));
  }
  return batches;
}

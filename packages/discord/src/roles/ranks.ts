export interface RankEntry {
  name: string;
  roleId: string;
  position: number;
}

export interface RankAssignment {
  name: string;
  roleId: string;
  action: 'add' | 'remove';
}

/**
 * Decide qué rangos asignar y cuáles retirar. El rango más alto que el miembro
 * posee gana: los de posición inferior se retiran y los superiores se añaden.
 */
export function planRankChange(
  ranks: RankEntry[],
  currentRoleIds: string[],
  targetRankName: string,
): { add: RankAssignment[]; remove: RankAssignment[]; ignored: boolean; reason?: string } {
  const ordered = [...ranks].sort((left, right) => right.position - left.position);
  const target = ordered.find((rank) => rank.name === targetRankName);

  if (!target) {
    return { add: [], remove: [], ignored: true, reason: 'Ese rango no existe' };
  }

  const current = ordered.find((rank) => currentRoleIds.includes(rank.roleId));

  if (current?.name === target.name) {
    return { add: [], remove: [], ignored: true, reason: 'El miembro ya tiene ese rango' };
  }

  if (current && current.position > target.position) {
    return {
      add: [],
      remove: [],
      ignored: true,
      reason: `El miembro ya tiene un rango superior (${current.name})`,
    };
  }

  const add: RankAssignment[] = [{ name: target.name, roleId: target.roleId, action: 'add' }];
  const remove: RankAssignment[] = [];

  for (const rank of ordered) {
    if (rank.position < target.position && currentRoleIds.includes(rank.roleId)) {
      remove.push({ name: rank.name, roleId: rank.roleId, action: 'remove' });
    }
  }

  return { add, remove, ignored: false };
}

/** Rango efectivo de un miembro según los roles que tiene. */
export function effectiveRank(ranks: RankEntry[], currentRoleIds: string[]): RankEntry | null {
  const owned = ranks
    .filter((rank) => currentRoleIds.includes(rank.roleId))
    .sort((left, right) => right.position - left.position);
  return owned[0] ?? null;
}

/**
 * Valida la definición de un rango. Devuelve una lista de problemas para que la
 * interfaz pueda mostrarlos sin lanzar excepciones.
 */
export function validateRank(input: {
  name: string;
  roleId: string;
  position: number;
  existingNames: string[];
}): string[] {
  const issues: string[] = [];
  const name = input.name.trim();

  if (name.length < 2 || name.length > 32) {
    issues.push('El nombre debe tener entre 2 y 32 caracteres');
  }
  if (!/^[a-zA-Z0-9 _-]+$/.test(name)) {
    issues.push('El nombre solo admite letras, números, espacios, guion y guion bajo');
  }
  if (input.existingNames.some((existing) => existing.toLowerCase() === name.toLowerCase())) {
    issues.push('Ya existe un rango con ese nombre');
  }
  if (!/^\d{5,25}$/.test(input.roleId.trim())) {
    issues.push('El identificador del rol no es válido');
  }
  if (!Number.isInteger(input.position) || input.position < 0 || input.position > 100) {
    issues.push('La posición debe ser un número entero entre 0 y 100');
  }

  return issues;
}

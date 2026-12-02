import { describe, expect, it } from 'vitest';
import {
  chunkMembers,
  effectiveRank,
  planBulkRole,
  planRankChange,
  validateRank,
  type BulkMember,
  type RankEntry,
} from '../src/index';

const ranks: RankEntry[] = [
  { name: 'bronce', roleId: 'r-bronce', position: 1 },
  { name: 'plata', roleId: 'r-plata', position: 2 },
  { name: 'oro', roleId: 'r-oro', position: 3 },
];

describe('planRankChange', () => {
  it('añade el rango solicitado', () => {
    const plan = planRankChange(ranks, [], 'plata');
    expect(plan.add).toEqual([{ name: 'plata', roleId: 'r-plata', action: 'add' }]);
    expect(plan.ignored).toBe(false);
  });

  it('retira los rangos inferiores al ascendender', () => {
    const plan = planRankChange(ranks, ['r-bronce'], 'plata');
    expect(plan.add[0]?.name).toBe('plata');
    expect(plan.remove.map((entry) => entry.name)).toEqual(['bronce']);
  });

  it('retira varios rangos inferiores', () => {
    const plan = planRankChange(ranks, ['r-bronce', 'r-plata'], 'oro');
    expect(plan.remove.map((entry) => entry.name).sort()).toEqual(['bronce', 'plata']);
  });

  it('ignora el rango que el miembro ya tiene', () => {
    const plan = planRankChange(ranks, ['r-plata'], 'plata');
    expect(plan.ignored).toBe(true);
    expect(plan.reason).toContain('ya tiene');
  });

  it('no degrada a un miembro con rango superior', () => {
    const plan = planRankChange(ranks, ['r-oro'], 'plata');
    expect(plan.ignored).toBe(true);
    expect(plan.reason).toContain('superior');
  });

  it('rechaza un rango inexistente', () => {
    const plan = planRankChange(ranks, [], 'diamante');
    expect(plan.ignored).toBe(true);
  });
});

describe('effectiveRank', () => {
  it('devuelve el rango más alto', () => {
    expect(effectiveRank(ranks, ['r-bronce', 'r-oro'])?.name).toBe('oro');
  });

  it('devuelve null sin rangos', () => {
    expect(effectiveRank(ranks, [])).toBeNull();
  });
});

describe('validateRank', () => {
  const base = { roleId: '700000000000000001', position: 1, existingNames: [] };

  it('acepta una definición correcta', () => {
    expect(validateRank({ ...base, name: 'Plata I' })).toHaveLength(0);
  });

  it('rechaza un nombre demasiado corto', () => {
    expect(validateRank({ ...base, name: 'x' }).length).toBeGreaterThan(0);
  });

  it('rechaza nombres duplicados sin distinguir mayúsculas', () => {
    const issues = validateRank({
      ...base,
      name: 'Plata',
      existingNames: ['plata'],
    });
    expect(issues.some((issue) => issue.includes('Ya existe'))).toBe(true);
  });

  it('rechaza caracteres no permitidos', () => {
    expect(validateRank({ ...base, name: 'oro!!' }).length).toBeGreaterThan(0);
  });

  it('rechaza un identificador de rol inválido', () => {
    expect(validateRank({ ...base, name: 'Oro', roleId: 'abc' }).length).toBeGreaterThan(0);
  });

  it('rechaza una posición fuera de rango', () => {
    expect(validateRank({ ...base, name: 'Oro', position: -1 }).length).toBeGreaterThan(0);
    expect(validateRank({ ...base, name: 'Oro', position: 101 }).length).toBeGreaterThan(0);
  });
});

describe('planBulkRole', () => {
  const members: BulkMember[] = [
    { id: 'u1', bot: false, roleIds: [], highestRolePosition: 1 },
    { id: 'u2', bot: true, roleIds: [], highestRolePosition: 1 },
    { id: 'u3', bot: false, roleIds: ['700000000000000009'], highestRolePosition: 1 },
    { id: 'u4', bot: false, roleIds: [], highestRolePosition: 50 },
  ];
  const roleId = '700000000000000009';

  it('añade el rol a todos los miembros posibles', () => {
    const plan = planBulkRole({
      members,
      target: 'all',
      roleId,
      operation: 'add',
      botPosition: 10,
    });
    expect(plan.affected.sort()).toEqual(['u1', 'u2']);
    expect(plan.unchanged).toEqual(['u3']);
    expect(plan.skipped).toEqual(['u4']);
  });

  it('filtra solo humanos', () => {
    const plan = planBulkRole({
      members,
      target: 'humans',
      roleId,
      operation: 'add',
      botPosition: 10,
    });
    expect(plan.affected).toEqual(['u1']);
    expect(plan.affected).not.toContain('u2');
  });

  it('filtra solo bots', () => {
    const plan = planBulkRole({
      members,
      target: 'bots',
      roleId,
      operation: 'add',
      botPosition: 10,
    });
    expect(plan.affected).toEqual(['u2']);
  });

  it('respeta la jerarquía de roles', () => {
    const plan = planBulkRole({
      members,
      target: 'all',
      roleId,
      operation: 'add',
      botPosition: 10,
    });
    expect(plan.skipped).toContain('u4');
    expect(plan.affected).not.toContain('u4');
  });

  it('retira el rol a quienes lo tienen', () => {
    const plan = planBulkRole({
      members,
      target: 'all',
      roleId,
      operation: 'remove',
      botPosition: 10,
    });
    expect(plan.affected).toEqual(['u3']);
  });

  it('filtra por un rol requerido', () => {
    const plan = planBulkRole({
      members,
      target: 'in',
      roleId: '700000000000000010',
      operation: 'add',
      botPosition: 10,
      requiredRoleId: '700000000000000009',
    });
    expect(plan.affected).toEqual(['u3']);
  });

  it('no modifica nada sin el rol requerido', () => {
    const plan = planBulkRole({
      members,
      target: 'in',
      roleId,
      operation: 'add',
      botPosition: 10,
    });
    expect(plan.affected).toHaveLength(0);
  });
});

describe('chunkMembers', () => {
  it('divide en lotes del tamaño indicado', () => {
    expect(chunkMembers(['a', 'b', 'c'], 2)).toEqual([['a', 'b'], ['c']]);
  });

  it('devuelve un lote con todo si el tamaño no es válido', () => {
    expect(chunkMembers(['a'], 0)).toEqual([['a']]);
  });

  it('devuelve vacío sin miembros', () => {
    expect(chunkMembers([], 10)).toEqual([]);
  });
});

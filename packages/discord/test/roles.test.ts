import { describe, expect, it } from 'vitest';
import {
  behaviorFor,
  fitsSingleMessage,
  normalizeEmoji,
  planDistribution,
  planRoleChange,
  totalMessages,
  type RolePair,
} from '../src/index';

function pairs(count: number): RolePair[] {
  return Array.from({ length: count }, (_, index) => ({
    emoji: '⭐',
    roleId: `role-${index}`,
  }));
}

describe('reparto de roles', () => {
  it('coloca hasta 20 reacciones en un mensaje', () => {
    const plan = planDistribution(pairs(20));
    expect(plan.reactions).toHaveLength(20);
    expect(plan.overflow).toHaveLength(0);
  });

  it('reparte el exceso en mensajes adicionales', () => {
    const plan = planDistribution(pairs(45));
    expect(plan.reactions).toHaveLength(20);
    expect(plan.overflow).toHaveLength(2);
    expect(plan.overflow[0]).toHaveLength(20);
    expect(plan.overflow[1]).toHaveLength(5);
  });

  it('no pierde ningún par al repartir', () => {
    const plan = planDistribution(pairs(63));
    const total =
      plan.reactions.length + plan.overflow.reduce((sum, bucket) => sum + bucket.length, 0);
    expect(total).toBe(63);
  });

  it('indica si cabe en un solo mensaje', () => {
    expect(fitsSingleMessage(pairs(20))).toBe(true);
    expect(fitsSingleMessage(pairs(21))).toBe(false);
  });

  it('calcula el número de mensajes necesarios', () => {
    expect(totalMessages(pairs(20))).toBe(1);
    expect(totalMessages(pairs(21))).toBe(2);
    expect(totalMessages(pairs(100))).toBe(5);
  });

  it('agrupa los pares de menú en el desplegable', () => {
    const mixed: RolePair[] = [
      { roleId: 'a', style: 'select' },
      { roleId: 'b', style: 'reaction', emoji: '⭐' },
    ];
    const plan = planDistribution(mixed, true);
    expect(plan.select.map((pair) => pair.roleId)).toEqual(['a']);
    expect(plan.reactions.map((pair) => pair.roleId)).toEqual(['b']);
  });
});

describe('emoji', () => {
  it('acepta un emoji unicode', () => {
    expect(normalizeEmoji('⭐')).toBe('⭐');
  });

  it('convierte un emoji personalizado', () => {
    expect(normalizeEmoji('<:pizza:123456789>')).toBe('pizza:123456789');
  });

  it('acepta el formato nombre:id', () => {
    expect(normalizeEmoji('pizza:123456789')).toBe('pizza:123456789');
  });

  it('rechaza texto que no es emoji', () => {
    expect(normalizeEmoji('hola')).toBeNull();
  });
});

describe('comportamiento por tipo', () => {
  it('unique obliga a una sola elección', () => {
    expect(behaviorFor('unique').singleChoice).toBe(true);
  });

  it('verify solo permite añadir', () => {
    expect(behaviorFor('verify').addOnly).toBe(true);
  });

  it('drop solo permite quitar', () => {
    expect(behaviorFor('drop').removeOnly).toBe(true);
  });

  it('un tipo desconocido se trata como normal', () => {
    expect(behaviorFor('inventado').singleChoice).toBe(false);
  });
});

describe('planRoleChange', () => {
  it('añade el rol cuando no lo tiene', () => {
    const plan = planRoleChange({
      type: 'normal',
      currentRoleIds: [],
      targetRoleId: 'r1',
      selectedRoleIds: [],
    });
    expect(plan.add).toEqual(['r1']);
    expect(plan.remove).toEqual([]);
  });

  it('quita el rol cuando ya lo tiene', () => {
    const plan = planRoleChange({
      type: 'normal',
      currentRoleIds: ['r1'],
      targetRoleId: 'r1',
      selectedRoleIds: [],
    });
    expect(plan.remove).toEqual(['r1']);
  });

  it('en modo unique retira los demás roles', () => {
    const plan = planRoleChange({
      type: 'unique',
      currentRoleIds: ['r1', 'r2'],
      targetRoleId: 'r3',
      selectedRoleIds: [],
    });
    expect(plan.add).toEqual(['r3']);
    expect(plan.remove.sort()).toEqual(['r1', 'r2']);
  });

  it('en modo verify ignora el intento de quitar', () => {
    const plan = planRoleChange({
      type: 'verify',
      currentRoleIds: ['r1'],
      targetRoleId: 'r1',
      selectedRoleIds: [],
    });
    expect(plan.ignored).toBe(true);
  });

  it('respeta el límite de roles', () => {
    const plan = planRoleChange({
      type: 'normal',
      currentRoleIds: ['r1', 'r2'],
      targetRoleId: 'r3',
      selectedRoleIds: [],
      roleLimit: 2,
    });
    expect(plan.ignored).toBe(true);
  });

  it('ignora las interacciones cuando el mensaje está bloqueado', () => {
    const plan = planRoleChange({
      type: 'lock',
      currentRoleIds: [],
      targetRoleId: 'r1',
      selectedRoleIds: [],
    });
    expect(plan.ignored).toBe(true);
  });
});

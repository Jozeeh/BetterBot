import { describe, expect, it } from 'vitest';
import { planLockdown } from '../src/moderation/extras';
import { selectExpired } from '../../worker/src/jobs/moderation';

describe('planLockdown', () => {
  it('bloquea solo los canales que permiten escribir', () => {
    const plan = planLockdown([
      { id: 'a', name: 'general', canSend: true },
      { id: 'b', name: 'solo-lectura', canSend: false },
    ]);

    expect(plan.toLock).toEqual(['a']);
    expect(plan.alreadyLocked).toEqual(['b']);
  });

  it('devuelve vacío cuando todo está bloqueado', () => {
    const plan = planLockdown([{ id: 'a', name: 'x', canSend: false }]);
    expect(plan.toLock).toHaveLength(0);
    expect(plan.alreadyLocked).toEqual(['a']);
  });

  it('maneja una lista vacía', () => {
    const plan = planLockdown([]);
    expect(plan.toLock).toHaveLength(0);
    expect(plan.alreadyLocked).toHaveLength(0);
  });
});

describe('selectExpired', () => {
  const now = new Date('2026-12-02T12:00:00Z');

  function entry(partial: {
    id: string;
    action?: string;
    active?: boolean;
    expiresAt?: Date | null;
  }) {
    return {
      id: partial.id,
      action: partial.action ?? 'tempban',
      guildId: 'guild-1',
      targetId: 'user-1',
      caseNumber: 1,
      active: partial.active ?? true,
      expiresAt:
        partial.expiresAt === undefined ? new Date('2026-12-02T11:00:00Z') : partial.expiresAt,
    };
  }

  it('incluye los casos vencidos y activos', () => {
    const expired = selectExpired([entry({ id: 'a' })], now);
    expect(expired).toHaveLength(1);
    expect(expired[0]?.id).toBe('a');
  });

  it('ignora los casos que aún no vencen', () => {
    const expired = selectExpired(
      [entry({ id: 'a', expiresAt: new Date('2026-12-02T13:00:00Z') })],
      now,
    );
    expect(expired).toHaveLength(0);
  });

  it('ignora los casos ya marcados como inactivos', () => {
    const expired = selectExpired([entry({ id: 'a', active: false })], now);
    expect(expired).toHaveLength(0);
  });

  it('ignora los casos permanentes sin expiración', () => {
    const expired = selectExpired([entry({ id: 'a', expiresAt: null })], now);
    expect(expired).toHaveLength(0);
  });

  it('devuelve solo los campos necesarios', () => {
    const expired = selectExpired([entry({ id: 'a', action: 'timeout' })], now);
    expect(expired[0]).toEqual({
      id: 'a',
      action: 'timeout',
      guildId: 'guild-1',
      targetId: 'user-1',
      caseNumber: 1,
    });
  });

  it('procesa varios casos a la vez', () => {
    const expired = selectExpired(
      [
        entry({ id: 'a' }),
        entry({ id: 'b', active: false }),
        entry({ id: 'c', expiresAt: new Date('2026-12-01T10:00:00Z') }),
      ],
      now,
    );
    expect(expired.map((item) => item.id)).toEqual(['a', 'c']);
  });
});

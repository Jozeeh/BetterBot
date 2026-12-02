import { describe, expect, it } from 'vitest';
import { LevelEvents } from '../src/levels/events';

describe('enfriamiento de experiencia', () => {
  it('purga solo los enfriamientos vencidos', () => {
    const events = new LevelEvents('bot');
    const now = Date.now();
    const cooldowns = events['cooldowns'] as Map<string, number>;
    cooldowns.set('g:antiguo', now - 120_000);
    cooldowns.set('g:reciente', now - 1_000);

    events.pruneCooldowns(now);

    expect(events.cooldownCount).toBe(1);
    expect(cooldowns.has('g:reciente')).toBe(true);
  });
});

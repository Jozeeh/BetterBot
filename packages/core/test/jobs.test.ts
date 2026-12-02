import { describe, expect, it } from 'vitest';
import { isBotOnlyJob } from '../src/jobs';

describe('trabajos exclusivos del bot', () => {
  it('reserva al bot los trabajos que necesitan Discord', () => {
    for (const kind of ['autopurge.channel', 'roles.apply', 'moderation.unban', 'bot.image']) {
      expect(isBotOnlyJob(kind)).toBe(true);
    }
  });

  it('deja al worker el resto de trabajos', () => {
    expect(isBotOnlyJob('audit.prune')).toBe(false);
  });
});

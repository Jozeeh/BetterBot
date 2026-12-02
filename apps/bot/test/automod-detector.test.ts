import { describe, expect, it } from 'vitest';
import type { MessageSnapshot } from '@betterbot/discord';
import { AutomodDetector, punishmentsFor } from '../src/automod/detector';

function snapshot(authorId: string, timestamp: number): MessageSnapshot {
  return {
    content: 'hola',
    attachmentCount: 0,
    mentionCount: 0,
    roleMentionCount: 0,
    authorId,
    channelId: 'c1',
    timestamp,
    isBot: false,
  };
}

describe('castigos de automod por regla', () => {
  it('respeta los castigos configurados en la regla', () => {
    expect(punishmentsFor(JSON.stringify([{ type: 'ban' }]))).toEqual([{ type: 'ban' }]);
  });

  it('borra el mensaje cuando la regla no tiene castigos válidos', () => {
    expect(punishmentsFor('[]')).toEqual([{ type: 'delete' }]);
    expect(punishmentsFor('no es json')).toEqual([{ type: 'delete' }]);
  });
});

describe('historial de mensajes de automod', () => {
  it('descarta el historial de autores inactivos', () => {
    const detector = new AutomodDetector('bot');
    const now = Date.now();

    detector['pushHistory']('g1', snapshot('antiguo', now - 60 * 60_000));
    detector['pushHistory']('g1', snapshot('reciente', now));
    expect(detector.historySize).toBe(2);

    detector.pruneHistory(now);
    expect(detector.historySize).toBe(1);
  });
});

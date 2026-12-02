import { describe, expect, it } from 'vitest';
import {
  planPurge,
  matchesPurgeType,
  BULK_DELETE_MAX_AGE_MS,
  MIN_AGE_MS,
  type PurgeCandidate,
} from '../src/autopurge/purge';

const NOW = 1_800_000_000_000;

function message(partial: Partial<PurgeCandidate> & { id: string }): PurgeCandidate {
  return {
    createdAt: NOW - 60 * 60 * 1000,
    content: 'hola',
    authorBot: false,
    attachmentCount: 0,
    pinned: false,
    ...partial,
  };
}

describe('matchesPurgeType', () => {
  it('marca todo con el tipo all', () => {
    expect(matchesPurgeType('all', message({ id: '1' }))).toBe(true);
  });

  it('separa humanos y bots', () => {
    expect(matchesPurgeType('humans', message({ id: '1', authorBot: false }))).toBe(true);
    expect(matchesPurgeType('humans', message({ id: '2', authorBot: true }))).toBe(false);
    expect(matchesPurgeType('bots', message({ id: '3', authorBot: true }))).toBe(true);
  });

  it('detecta enlaces', () => {
    expect(matchesPurgeType('links', message({ id: '1', content: 'mira https://e.com' }))).toBe(
      true,
    );
    expect(matchesPurgeType('links', message({ id: '2', content: 'sin enlaces' }))).toBe(false);
  });

  it('detecta invitaciones', () => {
    expect(matchesPurgeType('invites', message({ id: '1', content: 'discord.gg/abc' }))).toBe(true);
    expect(matchesPurgeType('invites', message({ id: '2', content: 'hola' }))).toBe(false);
  });

  it('detecta adjuntos', () => {
    expect(matchesPurgeType('attachments', message({ id: '1', attachmentCount: 2 }))).toBe(true);
    expect(matchesPurgeType('attachments', message({ id: '2', attachmentCount: 0 }))).toBe(false);
  });
});

describe('planPurge', () => {
  it('conserva los mensajes más recientes indicados', () => {
    const candidates = [
      message({ id: 'a', createdAt: NOW - 300_000 }),
      message({ id: 'b', createdAt: NOW - 200_000 }),
      message({ id: 'c', createdAt: NOW - 100_000 }),
    ];
    const plan = planPurge(candidates, 'all', 2, NOW);
    expect(plan.bulk).toEqual(['a']);
    expect(plan.kept).toBe(2);
  });

  it('no borra mensajes fijados', () => {
    const candidates = [message({ id: 'a', pinned: true })];
    const plan = planPurge(candidates, 'all', 0, NOW);
    expect(plan.bulk).toEqual([]);
    expect(plan.kept).toBe(1);
  });

  it('respeta el margen mínimo de antigüedad', () => {
    const candidates = [message({ id: 'a', createdAt: NOW - MIN_AGE_MS / 2 })];
    const plan = planPurge(candidates, 'all', 0, NOW);
    expect(plan.bulk).toEqual([]);
    expect(plan.kept).toBe(1);
  });

  it('separa los mensajes antiguos para borrado individual', () => {
    const candidates = [
      message({ id: 'nuevo', createdAt: NOW - 60_000 }),
      message({ id: 'viejo', createdAt: NOW - BULK_DELETE_MAX_AGE_MS - 86_400_000 }),
    ];
    const plan = planPurge(candidates, 'all', 0, NOW);
    expect(plan.bulk).toEqual(['nuevo']);
    expect(plan.individual).toEqual(['viejo']);
  });

  it('solo borra los mensajes del tipo indicado', () => {
    const candidates = [
      message({ id: 'humano', authorBot: false }),
      message({ id: 'bot', authorBot: true }),
    ];
    const plan = planPurge(candidates, 'bots', 0, NOW);
    expect(plan.bulk).toEqual(['bot']);
  });

  it('devuelve un plan vacío sin candidatos', () => {
    const plan = planPurge([], 'all', 5, NOW);
    expect(plan.bulk).toHaveLength(0);
    expect(plan.individual).toHaveLength(0);
    expect(plan.kept).toBe(0);
  });

  it('no muta el arreglo original', () => {
    const candidates = [message({ id: 'a' }), message({ id: 'b' })];
    const copy = [...candidates];
    planPurge(candidates, 'all', 0, NOW);
    expect(candidates).toEqual(copy);
  });
});

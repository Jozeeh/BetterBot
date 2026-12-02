import { describe, expect, it } from 'vitest';
import {
  capsRatio,
  containsInvite,
  containsWord,
  evaluateMessage,
  extractDomains,
  isSafeAttachment,
  matchesDomain,
  parsePunishments,
  serializePunishments,
  type MessageSnapshot,
} from '../src/index';

function snapshot(partial: Partial<MessageSnapshot> = {}): MessageSnapshot {
  return {
    content: 'hola',
    attachmentCount: 0,
    mentionCount: 0,
    roleMentionCount: 0,
    authorId: 'user-1',
    channelId: 'channel-1',
    timestamp: 1000,
    isBot: false,
    ...partial,
  };
}

describe('extraccion de enlaces', () => {
  it('obtiene el dominio sin www', () => {
    expect(extractDomains('mira https://www.ejemplo.com/ruta')).toEqual(['ejemplo.com']);
  });

  it('admite subdominios en la lista blanca', () => {
    expect(matchesDomain('cdn.ejemplo.com', 'ejemplo.com')).toBe(true);
  });

  it('no confunde dominios parecidos', () => {
    expect(matchesDomain('falsoejemplo.com', 'ejemplo.com')).toBe(false);
  });
});

describe('invitaciones', () => {
  it('detecta discord.gg', () => {
    expect(containsInvite('unete discord.gg/abc123')).toBe(true);
  });

  it('no marca texto normal', () => {
    expect(containsInvite('hola a todos')).toBe(false);
  });
});

describe('mayusculas', () => {
  it('calcula el porcentaje cuando hay suficiente texto', () => {
    expect(capsRatio('ESTO ES UN GRITO FUERTE')).toBe(100);
  });

  it('ignora textos por debajo del umbral', () => {
    expect(capsRatio('HOLA')).toBe(0);
  });

  it('calcula una mezcla', () => {
    const ratio = capsRatio('Hola Mundo Esto Es Una Prueba');
    expect(ratio).toBeGreaterThan(0);
    expect(ratio).toBeLessThan(100);
  });
});

describe('palabras prohibidas', () => {
  it('detecta la palabra completa', () => {
    expect(containsWord('eres un tonto', 'tonto')).toBe(true);
  });

  it('no detecta coincidencias parciales', () => {
    expect(containsWord('tontorron', 'tonto')).toBe(false);
  });
});

describe('adjuntos', () => {
  it('acepta extensiones seguras', () => {
    expect(isSafeAttachment('imagen.PNG')).toBe(true);
  });

  it('rechaza ejecutables', () => {
    expect(isSafeAttachment('virus.exe')).toBe(false);
  });
});

describe('castigos', () => {
  it('serializa y recupera la lista', () => {
    const original = [{ type: 'delete' as const }, { type: 'warn' as const }];
    expect(parsePunishments(serializePunishments(original))).toEqual(original);
  });

  it('descarta valores invalidos', () => {
    expect(parsePunishments('[{"type":"inventado"}]')).toEqual([]);
  });

  it('tolera contenido corrupto', () => {
    expect(parsePunishments('no-json')).toEqual([]);
  });
});

describe('evaluateMessage', () => {
  it('ignora a los bots', () => {
    const violations = evaluateMessage({
      message: snapshot({ isBot: true, mentionCount: 10 }),
      rules: [{ key: 'mentionSpam', threshold: 5 }],
      recentMessages: [],
      whitelisted: false,
    });
    expect(violations).toHaveLength(0);
  });

  it('ignora a los miembros en lista blanca', () => {
    const violations = evaluateMessage({
      message: snapshot({ mentionCount: 10 }),
      rules: [{ key: 'mentionSpam', threshold: 5 }],
      recentMessages: [],
      whitelisted: true,
    });
    expect(violations).toHaveLength(0);
  });

  it('detecta menciones masivas', () => {
    const violations = evaluateMessage({
      message: snapshot({ mentionCount: 6 }),
      rules: [{ key: 'mentionSpam', threshold: 5 }],
      recentMessages: [],
      whitelisted: false,
    });
    expect(violations[0]?.rule).toBe('mentionSpam');
  });

  it('detecta spam dentro del intervalo', () => {
    const recent = Array.from({ length: 5 }, (_, index) =>
      snapshot({ timestamp: 1000 - index * 100 }),
    );
    const violations = evaluateMessage({
      message: snapshot({ timestamp: 1000 }),
      rules: [{ key: 'spam', threshold: 5, windowSeconds: 10 }],
      recentMessages: recent,
      whitelisted: false,
    });
    expect(violations[0]?.rule).toBe('spam');
  });

  it('no marca spam fuera del intervalo', () => {
    const recent = Array.from({ length: 5 }, (_, index) =>
      snapshot({ timestamp: 1000 - index * 60000 }),
    );
    const violations = evaluateMessage({
      message: snapshot({ timestamp: 1000 }),
      rules: [{ key: 'spam', threshold: 5, windowSeconds: 10 }],
      recentMessages: recent,
      whitelisted: false,
    });
    expect(violations).toHaveLength(0);
  });

  it('bloquea enlaces fuera de la lista blanca', () => {
    const violations = evaluateMessage({
      message: snapshot({ content: 'https://malo.example' }),
      rules: [{ key: 'linkSpam', values: ['ejemplo.com'] }],
      recentMessages: [],
      whitelisted: false,
    });
    expect(violations[0]?.rule).toBe('linkSpam');
  });

  it('permite enlaces de la lista blanca', () => {
    const violations = evaluateMessage({
      message: snapshot({ content: 'https://ejemplo.com/algo' }),
      rules: [{ key: 'linkSpam', values: ['ejemplo.com'] }],
      recentMessages: [],
      whitelisted: false,
    });
    expect(violations).toHaveLength(0);
  });

  it('detecta exceso de mayusculas', () => {
    const violations = evaluateMessage({
      message: snapshot({ content: 'ESTO ES UN GRITO MUY FUERTE' }),
      rules: [{ key: 'caps', threshold: 70 }],
      recentMessages: [],
      whitelisted: false,
    });
    expect(violations[0]?.rule).toBe('caps');
  });

  it('no marca mayusculas normales', () => {
    const violations = evaluateMessage({
      message: snapshot({ content: 'Hola, como estas hoy por la tarde' }),
      rules: [{ key: 'caps', threshold: 70 }],
      recentMessages: [],
      whitelisted: false,
    });
    expect(violations).toHaveLength(0);
  });
});

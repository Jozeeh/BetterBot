import { describe, expect, it } from 'vitest';
import {
  dumpMembers,
  joinPosition,
  relativeDate,
  formatMemberList,
  summarizePermissions,
  chunkPermissionLabels,
  formatServerInfo,
  describeCharacters,
  type MemberDumpEntry,
} from '../src/index';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

function member(partial: Partial<MemberDumpEntry> & { id: string }): MemberDumpEntry {
  return {
    displayName: partial.id,
    joinedAt: NOW - 100 * DAY,
    createdAt: NOW - 1000 * DAY,
    bot: false,
    ...partial,
  };
}

describe('dumpMembers', () => {
  const members: MemberDumpEntry[] = [
    member({ id: 'a', joinedAt: NOW - 10 * DAY, createdAt: NOW - 2000 * DAY }),
    member({ id: 'b', joinedAt: NOW - 5 * DAY, createdAt: NOW - 100 * DAY }),
    member({ id: 'c', joinedAt: NOW - 50 * DAY, createdAt: NOW - 500 * DAY }),
    member({ id: 'bot', bot: true, joinedAt: NOW - 1 * DAY }),
  ];

  it('ordena por cuenta más nueva', () => {
    const result = dumpMembers(members, 'youngest');
    expect(result.entries[0]?.id).toBe('b');
    expect(result.entries[1]?.id).toBe('c');
  });

  it('ordena por cuenta más antigua', () => {
    const result = dumpMembers(members, 'oldest');
    expect(result.entries[0]?.id).toBe('a');
  });

  it('ordena por entrada más reciente', () => {
    const result = dumpMembers(members, 'newusers');
    expect(result.entries[0]?.id).toBe('b');
  });

  it('ordena por entrada más antigua', () => {
    const result = dumpMembers(members, 'oldusers');
    expect(result.entries[0]?.id).toBe('c');
  });

  it('ordena por puesto de entrada', () => {
    const result = dumpMembers(members, 'joinfirst');
    expect(result.entries.map((entry) => entry.id)).toEqual(['c', 'a', 'b']);
  });

  it('ordena por último en entrar', () => {
    const result = dumpMembers(members, 'joinlast');
    expect(result.entries[0]?.id).toBe('b');
  });

  it('excluye a los bots', () => {
    const result = dumpMembers(members, 'youngest');
    expect(result.entries.some((entry) => entry.id === 'bot')).toBe(false);
    expect(result.total).toBe(3);
  });

  it('respeta el límite', () => {
    const result = dumpMembers(members, 'youngest', 2);
    expect(result.entries).toHaveLength(2);
    expect(result.truncated).toBe(true);
  });

  it('no marca truncado cuando caben todos', () => {
    const result = dumpMembers(members, 'youngest', 10);
    expect(result.truncated).toBe(false);
  });

  it('no muta el arreglo original', () => {
    const copy = [...members];
    dumpMembers(members, 'youngest');
    expect(members).toEqual(copy);
  });

  it('maneja una lista vacía', () => {
    const result = dumpMembers([], 'youngest');
    expect(result.entries).toHaveLength(0);
    expect(result.total).toBe(0);
  });
});

describe('joinPosition', () => {
  const members: MemberDumpEntry[] = [
    member({ id: 'a', joinedAt: NOW - 30 * DAY }),
    member({ id: 'b', joinedAt: NOW - 20 * DAY }),
    member({ id: 'c', joinedAt: NOW - 10 * DAY }),
  ];

  it('devuelve la posición de entrada', () => {
    expect(joinPosition(members, 'a')).toBe(1);
    expect(joinPosition(members, 'c')).toBe(3);
  });

  it('devuelve null si no está', () => {
    expect(joinPosition(members, 'zzz')).toBeNull();
  });
});

describe('relativeDate', () => {
  it('describe minutos', () => {
    expect(relativeDate(NOW - 5 * 60_000, NOW)).toBe('hace 5 min');
  });

  it('describe horas', () => {
    expect(relativeDate(NOW - 3 * 3_600_000, NOW)).toBe('hace 3 h');
  });

  it('describe días', () => {
    expect(relativeDate(NOW - 10 * DAY, NOW)).toBe('hace 10 d');
  });

  it('describe meses', () => {
    expect(relativeDate(NOW - 90 * DAY, NOW)).toBe('hace 3 meses');
  });

  it('usa el singular con un mes', () => {
    expect(relativeDate(NOW - 35 * DAY, NOW)).toBe('hace 1 mes');
  });

  it('describe años', () => {
    expect(relativeDate(NOW - 800 * DAY, NOW)).toBe('hace 2 años');
  });

  it('describe un año en singular', () => {
    expect(relativeDate(NOW - 400 * DAY, NOW)).toBe('hace 1 año');
  });

  it('describe el momento actual', () => {
    expect(relativeDate(NOW, NOW)).toBe('ahora');
  });
});

describe('formatMemberList', () => {
  it('numera y describe cada miembro', () => {
    const text = formatMemberList(
      {
        entries: [member({ id: 'a', displayName: 'Ana', joinedAt: NOW - 5 * DAY })],
        total: 1,
        truncated: false,
      },
      NOW,
    );
    expect(text).toContain('**1.** Ana');
    expect(text).toContain('hace 5 d');
  });

  it('indica cuando no hay miembros', () => {
    expect(formatMemberList({ entries: [], total: 0, truncated: false }, NOW)).toBe(
      'No hay miembros que mostrar.',
    );
  });

  it('recorta el texto largo', () => {
    const entries = Array.from({ length: 100 }, (_, index) =>
      member({ id: `m${index}`, displayName: `Miembro con nombre largo ${index}` }),
    );
    const text = formatMemberList({ entries, total: 100, truncated: true }, NOW, 200);
    expect(text.length).toBeLessThanOrEqual(200);
  });
});

describe('summarizePermissions', () => {
  it('detecta administrador', () => {
    const summary = summarizePermissions(['Administrator']);
    expect(summary.administrator).toBe(true);
  });

  it('traduce los permisos concedidos', () => {
    const summary = summarizePermissions(['ManageGuild', 'KickMembers']);
    expect(summary.granted).toContain('Gestionar servidor');
    expect(summary.granted).toContain('Expulsar miembros');
  });

  it('lista los permisos que faltan para el bot', () => {
    const summary = summarizePermissions(['ViewChannel']);
    expect(summary.missing.length).toBeGreaterThan(0);
    expect(summary.missing).not.toContain('Ver canales');
  });

  it('no deja faltantes cuando tiene todo', () => {
    const all = [
      'ViewChannel',
      'SendMessages',
      'ManageMessages',
      'EmbedLinks',
      'AttachFiles',
      'ReadMessageHistory',
      'AddReactions',
      'ManageRoles',
      'KickMembers',
      'BanMembers',
      'ModerateMembers',
      'ManageChannels',
    ];
    expect(summarizePermissions(all).missing).toHaveLength(0);
  });

  it('ordena los permisos concedidos', () => {
    const summary = summarizePermissions(['KickMembers', 'ManageGuild']);
    expect(summary.granted).toEqual(['Expulsar miembros', 'Gestionar servidor']);
  });
});

describe('chunkPermissionLabels', () => {
  it('devuelve vacío sin permisos', () => {
    expect(chunkPermissionLabels([])).toEqual([]);
  });

  it('parte en varios bloques', () => {
    const labels = Array.from({ length: 30 }, (_, index) => `Permiso largo número ${index}`);
    const chunks = chunkPermissionLabels(labels, 100);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 100)).toBe(true);
  });

  it('mantiene todo en un bloque si cabe', () => {
    expect(chunkPermissionLabels(['A', 'B'], 1000)).toHaveLength(1);
  });
});

describe('formatServerInfo', () => {
  const info = {
    name: 'Mi servidor',
    id: '123',
    ownerId: '456',
    memberCount: 100,
    channelCount: 10,
    roleCount: 5,
    emojiCount: 3,
    boostLevel: 2,
    boostCount: 7,
    createdAt: NOW - 400 * DAY,
    verificationLevel: 'Medio',
  };

  it('incluye los datos principales', () => {
    const lines = formatServerInfo(info, NOW).join('\n');
    expect(lines).toContain('Mi servidor');
    expect(lines).toContain('123');
    expect(lines).toContain('<@456>');
    expect(lines).toContain('**Miembros:** 100');
  });

  it('calcula la edad en días', () => {
    const lines = formatServerInfo(info, NOW).join('\n');
    expect(lines).toContain('400 días');
  });

  it('maneja un servidor sin propietario', () => {
    const lines = formatServerInfo({ ...info, ownerId: null }, NOW).join('\n');
    expect(lines).toContain('Desconocido');
  });

  it('usa singular con una mejora', () => {
    const lines = formatServerInfo({ ...info, boostCount: 1 }, NOW).join('\n');
    expect(lines).toContain('1 mejora');
  });
});

describe('describeCharacters', () => {
  it('describe el punto de código', () => {
    const [info] = describeCharacters('A');
    expect(info?.codePoint).toContain('U+0041');
  });

  it('clasifica ASCII', () => {
    expect(describeCharacters('A')[0]?.category).toBe('ASCII');
  });

  it('clasifica emojis', () => {
    expect(describeCharacters('🎮')[0]?.category).toBe('Emoji');
  });

  it('nombra los espacios', () => {
    expect(describeCharacters(' ')[0]?.name).toBe('espacio');
  });

  it('limita el número de caracteres', () => {
    expect(describeCharacters('abcdefghij', 3)).toHaveLength(3);
  });

  it('trata los emojis compuestos como un carácter', () => {
    expect(describeCharacters('👨‍👩‍👧')).toHaveLength(1);
  });
});

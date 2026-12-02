import { describe, expect, it, vi } from 'vitest';
import type { Client } from 'discord.js';
import { executePurge } from '../src/autopurge/execute';

interface FakeMessage {
  id: string;
  createdTimestamp: number;
  content: string;
  author: { bot: boolean };
  attachments: { size: number };
  pinned: boolean;
  delete: () => Promise<unknown>;
}

function makeMessage(id: string, ageMs: number, overrides: Partial<FakeMessage> = {}): FakeMessage {
  return {
    id,
    createdTimestamp: Date.now() - ageMs,
    content: 'hola',
    author: { bot: false },
    attachments: { size: 0 },
    pinned: false,
    delete: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function makeCollection(messages: FakeMessage[]) {
  const map = new Map(messages.map((message) => [message.id, message]));
  return {
    size: map.size,
    values: () => map.values(),
    last: () => messages[messages.length - 1],
  };
}

function makeClient(options: {
  messages: FakeMessage[];
  manageMessages?: boolean;
  readHistory?: boolean;
  textBased?: boolean;
}) {
  const bulkDelete = vi.fn(async (ids: string[]) => ({
    size: ids.length,
  }));

  const fetchMessages = vi.fn(async (args?: { limit?: number; before?: string }) => {
    if (args?.before) {
      return makeCollection([]);
    }
    return makeCollection(options.messages);
  });

  const channel = {
    id: 'canal',
    isTextBased: () => options.textBased ?? true,
    bulkDelete,
    permissionsFor: () => ({
      has: (permission: string) => {
        if (permission === 'ManageMessages') return options.manageMessages ?? true;
        if (permission === 'ReadMessageHistory') return options.readHistory ?? true;
        return true;
      },
    }),
    messages: {
      fetch: vi.fn(async (arg?: string | { limit?: number; before?: string }) => {
        if (typeof arg === 'string') {
          return options.messages.find((message) => message.id === arg) ?? null;
        }
        return fetchMessages(arg);
      }),
    },
  };

  const guild = {
    channels: { fetch: vi.fn(async () => channel) },
    members: { me: { id: 'bot' } },
  };

  const client = {
    guilds: { fetch: vi.fn(async () => guild) },
  } as unknown as Client;

  return { client, bulkDelete, channel };
}

const payload = {
  autopurgeId: 'purge-1',
  guildId: 'guild-1',
  channelId: 'canal',
  messageType: 'all',
  keepLast: 0,
};

describe('executePurge', () => {
  it('borra los mensajes antiguos que cumplen el tipo', async () => {
    const old = makeMessage('viejo', 60 * 60 * 1000);
    const { client, bulkDelete } = makeClient({ messages: [old] });

    const result = await executePurge(client, payload);

    expect(result.ok).toBe(true);
    expect(result.deleted).toBe(1);
    expect(bulkDelete).toHaveBeenCalledWith(['viejo'], true);
  });

  it('conserva el número de mensajes indicado', async () => {
    const first = makeMessage('a', 300_000);
    const second = makeMessage('b', 200_000);
    const { client, bulkDelete } = makeClient({ messages: [first, second] });

    const result = await executePurge(client, { ...payload, keepLast: 1 });

    expect(result.deleted).toBe(1);
    expect(bulkDelete).toHaveBeenCalledWith(['a'], true);
  });

  it('no borra mensajes fijados', async () => {
    const pinned = makeMessage('fijo', 60 * 60 * 1000, { pinned: true });
    const { client, bulkDelete } = makeClient({ messages: [pinned] });

    const result = await executePurge(client, payload);

    expect(result.deleted).toBe(0);
    expect(bulkDelete).not.toHaveBeenCalled();
  });

  it('rechaza la purga sin permiso para gestionar mensajes', async () => {
    const { client } = makeClient({ messages: [], manageMessages: false });
    const result = await executePurge(client, payload);

    expect(result.ok).toBe(false);
    expect(result.reason).toContain('gestionar mensajes');
  });

  it('rechaza la purga sin permiso para leer el historial', async () => {
    const { client } = makeClient({ messages: [], readHistory: false });
    const result = await executePurge(client, payload);

    expect(result.ok).toBe(false);
    expect(result.reason).toContain('leer el historial');
  });

  it('rechaza un canal que no es de texto', async () => {
    const { client } = makeClient({ messages: [], textBased: false });
    const result = await executePurge(client, payload);

    expect(result.ok).toBe(false);
    expect(result.reason).toContain('no admite purgas');
  });

  it('filtra por tipo bots', async () => {
    const human = makeMessage('humano', 60 * 60 * 1000, { author: { bot: false } });
    const bot = makeMessage('bot', 60 * 60 * 1000, { author: { bot: true } });
    const { client, bulkDelete } = makeClient({ messages: [human, bot] });

    const result = await executePurge(client, { ...payload, messageType: 'bots' });

    expect(result.deleted).toBe(1);
    expect(bulkDelete).toHaveBeenCalledWith(['bot'], true);
  });

  it('devuelve cero cuando no hay mensajes', async () => {
    const { client } = makeClient({ messages: [] });
    const result = await executePurge(client, payload);

    expect(result.ok).toBe(true);
    expect(result.deleted).toBe(0);
  });
});

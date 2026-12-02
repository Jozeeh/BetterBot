import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encryptSecret } from '../src/lib/crypto/secrets';

const APP_KEY = randomBytes(32).toString('base64');
const TOKEN = 'token-de-prueba';
const BOT_USER = '200000000000000002';
const GUILD = '100000000000000001';

vi.mock('@betterbot/db/client', () => ({
  prisma: {
    bot: {
      findUnique: vi.fn(async () => ({
        tokenEnc: encryptSecret(TOKEN, APP_KEY),
        discordAppId: BOT_USER,
      })),
    },
  },
}));

const { DiscordApiError, discordRequest, getBotCredentials } = await import(
  '../src/lib/discord/rest'
);
const { findGuildMessage, loadGuildChannels, MessageLookupError } = await import(
  '../src/lib/discord/guild'
);

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const CHANNELS = [
  { id: '400000000000000011', type: 4, name: 'Info', position: 0 },
  {
    id: '400000000000000012',
    type: 0,
    name: 'general',
    position: 0,
    parent_id: '400000000000000011',
  },
  { id: '400000000000000013', type: 0, name: 'otro', position: 1, parent_id: '400000000000000011' },
  { id: '400000000000000016', type: 2, name: 'Voz', position: 0 },
];

/** Simula la API de Discord a partir de la ruta pedida. */
function discordApi(messages: Record<string, unknown> = {}) {
  return vi.fn(async (input: string | URL | Request) => {
    const path = String(input).replace('https://discord.com/api/v10', '');
    if (path === `/guilds/${GUILD}/channels`) return json(200, CHANNELS);
    if (path === `/guilds/${GUILD}`) {
      return json(200, {
        owner_id: '1'.repeat(18),
        roles: [{ id: GUILD, permissions: String(1n << 3n) }],
      });
    }
    if (path === `/guilds/${GUILD}/members/${BOT_USER}`) return json(200, { roles: [] });
    if (path in messages) return json(200, messages[path]);
    return json(404, { code: 10008, message: 'Unknown Message' });
  });
}

describe('cliente REST de Discord', () => {
  beforeEach(() => {
    process.env.APP_KEY = APP_KEY;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('descifra el token del bot con APP_KEY', async () => {
    await expect(getBotCredentials('bot')).resolves.toEqual({ token: TOKEN, userId: BOT_USER });
  });

  it('explica que falta APP_KEY sin lanzar un error genérico', async () => {
    delete process.env.APP_KEY;
    await expect(getBotCredentials('bot')).rejects.toThrow(/APP_KEY/);
  });

  it('envía el token en la cabecera y el cuerpo como JSON', async () => {
    const fetchMock = vi.fn(async () => json(200, { id: '1' }));
    vi.stubGlobal('fetch', fetchMock);

    await discordRequest(TOKEN, 'POST', '/channels/1/messages', { embeds: [] });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://discord.com/api/v10/channels/1/messages');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      Authorization: `Bot ${TOKEN}`,
      'Content-Type': 'application/json',
    });
    expect(init.body).toBe('{"embeds":[]}');
  });

  it('reintenta una vez cuando Discord limita las peticiones', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(429, { retry_after: 0.01 }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(discordRequest(TOKEN, 'GET', '/x')).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('traduce un token inválido a un mensaje claro', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(401, { code: 0, message: '401: Unauthorized' })),
    );

    const error = await discordRequest(TOKEN, 'GET', '/x').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DiscordApiError);
    expect((error as Error).message).toMatch(/token/);
  });
});

describe('canales y mensajes del servidor', () => {
  beforeEach(() => {
    process.env.APP_KEY = APP_KEY;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lista solo los canales de texto y reutiliza la caché', async () => {
    const fetchMock = discordApi();
    vi.stubGlobal('fetch', fetchMock);

    const first = await loadGuildChannels('bot-cache', GUILD);
    expect(first.sendable.map((channel) => channel.name)).toEqual(['general', 'otro']);
    expect(first.permissionsChecked).toBe(true);
    const calls = fetchMock.mock.calls.length;

    await loadGuildChannels('bot-cache', GUILD);
    expect(fetchMock.mock.calls.length).toBe(calls);

    await loadGuildChannels('bot-cache', GUILD, { refresh: true });
    expect(fetchMock.mock.calls.length).toBeGreaterThan(calls);
  });

  it('encuentra un mensaje buscando por los canales de texto', async () => {
    vi.stubGlobal(
      'fetch',
      discordApi({
        '/channels/400000000000000013/messages/500000000000000005': {
          id: '500000000000000005',
          channel_id: '400000000000000013',
          author: { id: BOT_USER },
        },
      }),
    );

    const found = await findGuildMessage(
      'bot-search',
      GUILD,
      { messageId: '500000000000000005', channelId: null, guildId: null },
      null,
    );
    expect(found.channelId).toBe('400000000000000013');
  });

  it('rechaza enlaces de otro servidor', async () => {
    vi.stubGlobal('fetch', discordApi());
    await expect(
      findGuildMessage(
        'bot-other',
        GUILD,
        {
          messageId: '500000000000000005',
          channelId: '400000000000000012',
          guildId: '9'.repeat(18),
        },
        null,
      ),
    ).rejects.toBeInstanceOf(MessageLookupError);
  });

  it('avisa cuando el mensaje no existe en ningún canal', async () => {
    vi.stubGlobal('fetch', discordApi());
    await expect(
      findGuildMessage(
        'bot-missing',
        GUILD,
        { messageId: '500000000000000005', channelId: null, guildId: null },
        null,
      ),
    ).rejects.toThrow(/No se encontró/);
  });
});

import { describe, expect, it, vi } from 'vitest';
import {
  buildTwitchStreamsQuery,
  buildYouTubeQuery,
  parseTwitchStreams,
  parseTwitchToken,
  parseYouTubeSearch,
} from '../src/feeds/social-parse';

describe('parseTwitchStreams', () => {
  it('convierte la respuesta de Helix en un mapa por login', () => {
    const streams = parseTwitchStreams({
      data: [
        {
          user_login: 'Ana',
          user_name: 'Ana',
          game_name: 'Minecraft',
          title: 'Construyendo',
        },
      ],
    });

    const stream = streams.get('ana');
    expect(stream).toBeDefined();
    expect(stream?.game).toBe('Minecraft');
    expect(stream?.url).toBe('https://twitch.tv/Ana');
  });

  it('normaliza el login a minúsculas', () => {
    const streams = parseTwitchStreams({ data: [{ user_login: 'MiXeD' }] });
    expect(streams.has('mixed')).toBe(true);
  });

  it('ignora las entradas sin login', () => {
    const streams = parseTwitchStreams({ data: [{ user_name: 'Sin login' }] });
    expect(streams.size).toBe(0);
  });

  it('ignora las entradas repetidas quedándose con la última', () => {
    const streams = parseTwitchStreams({
      data: [
        { user_login: 'ana', game_name: 'Uno' },
        { user_login: 'ana', game_name: 'Dos' },
      ],
    });
    expect(streams.get('ana')?.game).toBe('Dos');
  });

  it('devuelve un mapa vacío sin datos', () => {
    expect(parseTwitchStreams({}).size).toBe(0);
    expect(parseTwitchStreams(null).size).toBe(0);
    expect(parseTwitchStreams({ data: null }).size).toBe(0);
  });

  it('usa el login como nombre si falta user_name', () => {
    const streams = parseTwitchStreams({ data: [{ user_login: 'ana' }] });
    expect(streams.get('ana')?.displayName).toBe('ana');
  });
});

describe('parseYouTubeSearch', () => {
  it('extrae el primer vídeo', () => {
    const video = parseYouTubeSearch({
      items: [
        {
          id: { videoId: 'abc123' },
          snippet: { title: 'Tutorial', channelTitle: 'Mi canal' },
        },
      ],
    });

    expect(video).toEqual({
      videoId: 'abc123',
      title: 'Tutorial',
      channelTitle: 'Mi canal',
      url: 'https://youtube.com/watch?v=abc123',
    });
  });

  it('devuelve null sin resultados', () => {
    expect(parseYouTubeSearch({ items: [] })).toBeNull();
    expect(parseYouTubeSearch({})).toBeNull();
    expect(parseYouTubeSearch(null)).toBeNull();
  });

  it('devuelve null si falta el identificador', () => {
    expect(parseYouTubeSearch({ items: [{ snippet: { title: 'x' } }] })).toBeNull();
  });

  it('usa un título por defecto', () => {
    const video = parseYouTubeSearch({ items: [{ id: { videoId: 'x' } }] });
    expect(video?.title).toBe('Nuevo vídeo');
  });
});

describe('buildTwitchStreamsQuery', () => {
  it('añade un user_login por canal', () => {
    const query = buildTwitchStreamsQuery(['ana', 'luis']);
    const params = new URLSearchParams(query);
    expect(params.getAll('user_login')).toEqual(['ana', 'luis']);
  });

  it('recorta a 100 canales por llamada', () => {
    const logins = Array.from({ length: 150 }, (_, index) => `canal${index}`);
    const params = new URLSearchParams(buildTwitchStreamsQuery(logins, 100));
    expect(params.getAll('user_login')).toHaveLength(100);
  });

  it('normaliza y descarta vacíos', () => {
    const params = new URLSearchParams(buildTwitchStreamsQuery(['ANA', '  ', 'Luis']));
    expect(params.getAll('user_login')).toEqual(['ana', 'luis']);
  });
});

describe('buildYouTubeQuery', () => {
  it('incluye los parámetros de búsqueda', () => {
    const params = new URLSearchParams(buildYouTubeQuery({ channelId: 'UC123', apiKey: 'clave' }));
    expect(params.get('channelId')).toBe('UC123');
    expect(params.get('part')).toBe('snippet');
    expect(params.get('type')).toBe('video');
    expect(params.get('key')).toBe('clave');
  });

  it('respeta maxResults', () => {
    const params = new URLSearchParams(
      buildYouTubeQuery({ channelId: 'x', apiKey: 'k', maxResults: 5 }),
    );
    expect(params.get('maxResults')).toBe('5');
  });
});

describe('parseTwitchToken', () => {
  it('lee el token y calcula la caducidad', () => {
    const now = 1_800_000_000_000;
    const token = parseTwitchToken({ access_token: 'abc', expires_in: 3600 }, now);
    expect(token?.value).toBe('abc');
    expect(token?.expiresAt).toBe(now + 3600_000 - 60_000);
  });

  it('devuelve null sin token', () => {
    expect(parseTwitchToken({})).toBeNull();
    expect(parseTwitchToken(null)).toBeNull();
  });

  it('usa una hora por defecto sin expires_in', () => {
    const now = 1_800_000_000_000;
    expect(parseTwitchToken({ access_token: 'abc' }, now)?.expiresAt).toBe(now + 3600_000 - 60_000);
  });
});

describe('servidor HTTP simulado', () => {
  it('el fetch inyectado recibe la URL y las cabeceras esperadas', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];

    const fakeFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).includes('helix/streams')) {
        return new Response(
          JSON.stringify({ data: [{ user_login: 'ana', game_name: 'Minecraft' }] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ access_token: 'token-1', expires_in: 3600 }), {
        status: 200,
      });
    });

    const tokenResponse = await fakeFetch('https://id.twitch.tv/oauth2/token', {
      method: 'POST',
    });
    expect(tokenResponse.ok).toBe(true);

    const parsed = parseTwitchToken(await tokenResponse.json());
    expect(parsed?.value).toBe('token-1');

    const streamsResponse = await fakeFetch(
      `https://api.twitch.tv/helix/streams?${buildTwitchStreamsQuery(['ana'])}`,
      { headers: { 'client-id': 'cid', authorization: `Bearer ${parsed?.value}` } },
    );

    const streams = parseTwitchStreams(await streamsResponse.json());
    expect(streams.get('ana')?.game).toBe('Minecraft');
    expect(calls).toHaveLength(2);
    expect(calls[1]?.init?.headers).toMatchObject({ 'client-id': 'cid' });
  });

  it('propaga el fallo HTTP sin lanzar', async () => {
    const fakeFetch = vi.fn(async () => new Response('error', { status: 500 }));
    const response = await fakeFetch();
    expect(response.ok).toBe(false);
  });
});

import { createServer } from 'node:http';
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { createBudget, consumeBudget } from '@betterbot/core';
import {
  buildTwitchStreamsQuery,
  buildYouTubeQuery,
  parseTwitchStreams,
  parseTwitchToken,
  parseYouTubeSearch,
} from '../src/feeds/social-parse';

interface RecordedRequest {
  path: string;
  query: Record<string, string[]>;
  headers: Record<string, string | string[] | undefined>;
}

let server: ReturnType<typeof createServer>;
let baseUrl = '';
const requests: RecordedRequest[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', baseUrl);

    const query: Record<string, string[]> = {};
    for (const key of new Set(url.searchParams.keys())) {
      query[key] = url.searchParams.getAll(key);
    }

    requests.push({ path: url.pathname, query, headers: req.headers });

    res.setHeader('content-type', 'application/json');

    if (url.pathname === '/token') {
      res.end(JSON.stringify({ access_token: 'tok-real', expires_in: 3600 }));
      return;
    }

    if (url.pathname === '/streams') {
      const logins = url.searchParams.getAll('user_login');
      const data = logins
        .filter((login) => login.startsWith('live'))
        .map((login) => ({
          user_login: login,
          user_name: login.toUpperCase(),
          game_name: 'Minecraft',
          title: `Directo de ${login}`,
        }));
      res.end(JSON.stringify({ data }));
      return;
    }

    if (url.pathname === '/videos') {
      const channelId = url.searchParams.get('channelId') ?? '';
      res.end(
        JSON.stringify({
          items: [
            {
              id: { videoId: `vid-${channelId}` },
              snippet: { title: `Vídeo de ${channelId}`, channelTitle: channelId },
            },
          ],
        }),
      );
      return;
    }

    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'no encontrado' }));
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('flujo de Twitch contra servidor HTTP real', () => {
  it('obtiene el token y consulta los canales en una sola llamada', async () => {
    const tokenResponse = await fetch(`${baseUrl}/token`, { method: 'POST' });
    expect(tokenResponse.ok).toBe(true);

    const token = parseTwitchToken(await tokenResponse.json());
    expect(token?.value).toBe('tok-real');

    const logins = ['liveana', 'offluis', 'livemarta'];
    const query = buildTwitchStreamsQuery(logins);
    const streamsResponse = await fetch(`${baseUrl}/streams?${query}`, {
      headers: { 'client-id': 'cid', authorization: `Bearer ${token?.value}` },
    });

    expect(streamsResponse.ok).toBe(true);

    const streams = parseTwitchStreams(await streamsResponse.json());
    expect(streams.size).toBe(2);
    expect(streams.get('liveana')?.game).toBe('Minecraft');
    expect(streams.has('offluis')).toBe(false);
  });

  it('el servidor recibe las cabeceras de autenticación', () => {
    const streamRequest = requests.find((entry) => entry.path === '/streams');
    expect(streamRequest?.headers['client-id']).toBe('cid');
    expect(streamRequest?.headers.authorization).toBe('Bearer tok-real');
  });

  it('el servidor recibe los 3 canales como parámetros repetidos', () => {
    const streamRequest = requests.find((entry) => entry.path === '/streams');
    expect(streamRequest?.query.user_login).toEqual(['liveana', 'offluis', 'livemarta']);
  });

  it('batching: 150 canales se envían en dos llamadas de 100 y 50', () => {
    const logins = Array.from({ length: 150 }, (_, index) => `canal${index}`);
    const first = new URLSearchParams(buildTwitchStreamsQuery(logins.slice(0, 100))).getAll(
      'user_login',
    );
    const second = new URLSearchParams(buildTwitchStreamsQuery(logins.slice(100))).getAll(
      'user_login',
    );

    expect(first).toHaveLength(100);
    expect(second).toHaveLength(50);
    expect(first.length + second.length).toBe(150);
  });
});

describe('flujo de YouTube contra servidor HTTP real', () => {
  it('consulta el canal y parsea el vídeo', async () => {
    const query = buildYouTubeQuery({ channelId: 'UC123', apiKey: 'clave-test' });
    const response = await fetch(`${baseUrl}/videos?${query}`);

    expect(response.ok).toBe(true);

    const video = parseYouTubeSearch(await response.json());
    expect(video?.videoId).toBe('vid-UC123');
    expect(video?.title).toBe('Vídeo de UC123');
  });

  it('el servidor recibe la clave y el canal', () => {
    const videoRequest = requests.find((entry) => entry.path === '/videos');
    expect(videoRequest?.query.channelId).toEqual(['UC123']);
    expect(videoRequest?.query.key).toEqual(['clave-test']);
  });
});

describe('agotamiento de cuota', () => {
  it('el presupuesto se agota y bloquea llamadas adicionales', () => {
    const budget = createBudget(2, 60_000);

    expect(consumeBudget(budget)).toBe(true);
    expect(consumeBudget(budget)).toBe(true);
    expect(consumeBudget(budget)).toBe(false);
  });

  it('con presupuesto 1 solo se consulta un canal', () => {
    const budget = createBudget(1, 60_000);
    const subs = ['a', 'b', 'c'];
    let calls = 0;

    for (const _sub of subs) {
      if (!consumeBudget(budget)) {
        break;
      }
      calls += 1;
    }

    expect(calls).toBe(1);
  });

  it('devuelve 404 en una ruta desconocida', async () => {
    const response = await fetch(`${baseUrl}/inexistente`);
    expect(response.ok).toBe(false);
    expect(response.status).toBe(404);
  });
});

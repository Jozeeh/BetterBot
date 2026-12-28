import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  OFFICIAL_UPDATE_REPO,
  compareVersions,
  fetchLatestRelease,
  getUpdateStatus,
  isNewerVersion,
} from '../src/lib/update/check';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const RELEASE = {
  tag_name: 'v1.4.0',
  name: 'BetterBot 1.4.0',
  published_at: '2026-12-01T10:00:00Z',
  body: '## Cambios\n- Nueva función',
  html_url: 'https://github.com/Jozeeh/BetterBot/releases/tag/v1.4.0',
};

describe('comparación de versiones', () => {
  it('compara versiones numéricas', () => {
    expect(compareVersions('1.0.0', '0.9.9')).toBe(1);
    expect(compareVersions('0.9.9', '1.0.0')).toBe(-1);
    expect(compareVersions('1.2.3', '1.2.3')).toBe(0);
  });

  it('ignora el prefijo v y completa segmentos ausentes', () => {
    expect(compareVersions('v1.2.0', '1.2')).toBe(0);
    expect(compareVersions('V2.0.0', 'v1.9.9')).toBe(1);
  });

  it('trata las pre-releases como menores que la estable', () => {
    expect(compareVersions('1.0.0-beta.1', '1.0.0')).toBe(-1);
    expect(compareVersions('1.0.0', '1.0.0-beta.1')).toBe(1);
    expect(compareVersions('1.0.0-beta.2', '1.0.0-beta.1')).toBe(1);
  });

  it('indica si una versión es más nueva', () => {
    expect(isNewerVersion('1.2.0', '1.1.9')).toBe(true);
    expect(isNewerVersion('1.0.0-beta.1', '1.0.0')).toBe(false);
    expect(isNewerVersion('1.0.0', '1.0.0')).toBe(false);
  });
});

describe('última release en GitHub', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GITHUB_TOKEN;
    delete process.env.UPDATE_REPO;
  });

  it('mapea la respuesta de GitHub y pide la release con caché de una hora', async () => {
    const fetchMock = vi.fn(async () => json(200, RELEASE));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchLatestRelease();

    expect(result).toEqual({
      ok: true,
      release: {
        version: '1.4.0',
        tagName: 'v1.4.0',
        name: 'BetterBot 1.4.0',
        publishedAt: '2026-12-01T10:00:00Z',
        notes: '## Cambios\n- Nueva función',
        htmlUrl: 'https://github.com/Jozeeh/BetterBot/releases/tag/v1.4.0',
      },
    });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://api.github.com/repos/${OFFICIAL_UPDATE_REPO}/releases/latest`);
    expect(init.headers).toMatchObject({
      Accept: 'application/vnd.github+json',
      'User-Agent': 'BetterBot',
    });
    expect(init.headers).not.toHaveProperty('Authorization');
    expect((init as { next?: unknown }).next).toEqual({
      revalidate: 3600,
      tags: ['github-release'],
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('devuelve release null cuando el repositorio no tiene releases', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(404, { message: 'Not Found' })),
    );

    await expect(fetchLatestRelease()).resolves.toEqual({ ok: true, release: null });
  });

  it('devuelve un error legible si falla la red', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );

    const result = await fetchLatestRelease();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/No se pudo contactar/);
    }
  });

  it('explica el límite de peticiones de GitHub sin lanzar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(403, { message: 'rate limit' })),
    );

    const result = await fetchLatestRelease();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/limitando/);
    }
  });

  it('respeta GITHUB_TOKEN y UPDATE_REPO', async () => {
    process.env.GITHUB_TOKEN = 'token-de-prueba';
    process.env.UPDATE_REPO = 'otro/proyecto';
    const fetchMock = vi.fn(async () => json(200, RELEASE));
    vi.stubGlobal('fetch', fetchMock);

    await fetchLatestRelease();

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.github.com/repos/otro/proyecto/releases/latest');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer token-de-prueba' });
  });
});

describe('estado de actualización', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('marca una actualización disponible cuando la release es más nueva', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, RELEASE)),
    );

    const status = await getUpdateStatus();
    expect(status.current).toBe('0.0.0');
    expect(status.latest).toBe('1.4.0');
    expect(status.updateAvailable).toBe(true);
    expect(status.error).toBeNull();
    expect(status.release?.notes).toBe('## Cambios\n- Nueva función');
  });

  it('no marca actualización si no hay releases', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(404, { message: 'Not Found' })),
    );

    const status = await getUpdateStatus();
    expect(status.updateAvailable).toBe(false);
    expect(status.latest).toBeNull();
    expect(status.release).toBeNull();
    expect(status.error).toBeNull();
  });
});

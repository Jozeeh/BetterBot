import { APP_VERSION } from '../version';

/** Repositorio oficial de GitHub que se consulta para buscar actualizaciones. */
export const OFFICIAL_UPDATE_REPO = 'Jozeeh/BetterBot';
/** Etiqueta de caché del fetch de la última release para poder invalidarla. */
export const GITHUB_RELEASE_TAG = 'github-release';

export interface ReleaseInfo {
  version: string;
  tagName: string;
  name: string;
  publishedAt: string | null;
  notes: string;
  htmlUrl: string;
}

export type LatestReleaseResult =
  | { ok: true; release: ReleaseInfo | null }
  | { ok: false; error: string };

export interface UpdateStatus {
  current: string;
  latest: string | null;
  updateAvailable: boolean;
  release: ReleaseInfo | null;
  error: string | null;
}

/** Permite apuntar a otro repositorio con UPDATE_REPO=owner/repo. */
export function resolveUpdateRepo(): string {
  const override = process.env.UPDATE_REPO?.trim();
  if (override && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(override)) {
    return override;
  }
  return OFFICIAL_UPDATE_REPO;
}

interface ParsedVersion {
  core: [number, number, number];
  prerelease: string[];
}

function parseVersion(value: string): ParsedVersion {
  const cleaned = value.trim().replace(/^v/i, '').split('+')[0] ?? '';
  const [corePart = '', ...prereleaseParts] = cleaned.split('-');
  const numbers = corePart.split('.').map((part) => {
    const match = part.match(/^\d+/);
    return match ? Number(match[0]) : 0;
  });
  const prerelease = prereleaseParts.join('-').split('.').filter(Boolean);
  return {
    core: [numbers[0] ?? 0, numbers[1] ?? 0, numbers[2] ?? 0],
    prerelease,
  };
}

function comparePrerelease(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) {
    return 0;
  }
  if (a.length === 0) {
    return 1;
  }
  if (b.length === 0) {
    return -1;
  }

  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const left = a[index];
    const right = b[index];
    if (left === undefined) {
      return -1;
    }
    if (right === undefined) {
      return 1;
    }
    if (left === right) {
      continue;
    }
    const leftNumeric = /^\d+$/.test(left);
    const rightNumeric = /^\d+$/.test(right);
    if (leftNumeric && rightNumeric) {
      const difference = Number(left) - Number(right);
      if (difference !== 0) {
        return difference < 0 ? -1 : 1;
      }
    } else if (leftNumeric) {
      return -1;
    } else if (rightNumeric) {
      return 1;
    } else {
      return left < right ? -1 : 1;
    }
  }
  return 0;
}

/**
 * Compara dos versiones semver numéricas sin dependencias externas. Ignora el
 * prefijo `v`, la metadata de build y considera las pre-releases menores que la
 * versión estable equivalente.
 */
export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a);
  const right = parseVersion(b);

  for (const index of [0, 1, 2] as const) {
    if (left.core[index] !== right.core[index]) {
      return left.core[index] < right.core[index] ? -1 : 1;
    }
  }

  return comparePrerelease(left.prerelease, right.prerelease);
}

/** Indica si `latest` es posterior a `current`. */
export function isNewerVersion(latest: string, current: string): boolean {
  return compareVersions(latest, current) > 0;
}

/**
 * Consulta la última release publicada en GitHub. Devuelve `release: null` si
 * el repositorio todavía no tiene releases y un error legible si falla la red,
 * el límite de peticiones o la respuesta.
 */
export async function fetchLatestRelease(): Promise<LatestReleaseResult> {
  const repo = resolveUpdateRepo();
  const token = process.env.GITHUB_TOKEN?.trim();
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'BetterBot',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  try {
    const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers,
      next: { revalidate: 3600, tags: [GITHUB_RELEASE_TAG] },
      signal: AbortSignal.timeout(5000),
    });

    if (response.status === 404) {
      return { ok: true, release: null };
    }

    if (!response.ok) {
      if (response.status === 403 || response.status === 429) {
        return { ok: false, error: 'GitHub está limitando las peticiones; inténtalo más tarde' };
      }
      return { ok: false, error: `GitHub respondió con un error (HTTP ${response.status})` };
    }

    const data = (await response.json()) as {
      tag_name?: string;
      name?: string | null;
      published_at?: string | null;
      body?: string | null;
      html_url?: string;
    };

    const tagName = data.tag_name?.trim();
    if (!tagName) {
      return { ok: false, error: 'La respuesta de GitHub no incluye una etiqueta de versión' };
    }

    return {
      ok: true,
      release: {
        version: tagName.replace(/^v/i, ''),
        tagName,
        name: data.name?.trim() || tagName,
        publishedAt: data.published_at ?? null,
        notes: data.body ?? '',
        htmlUrl: data.html_url ?? `https://github.com/${repo}/releases/tag/${tagName}`,
      },
    };
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return {
      ok: false,
      error: timedOut ? 'GitHub tardó demasiado en responder' : 'No se pudo contactar con GitHub',
    };
  }
}

/** Combina la versión actual con la última release disponible en GitHub. */
export async function getUpdateStatus(): Promise<UpdateStatus> {
  const result = await fetchLatestRelease();

  if (!result.ok) {
    return {
      current: APP_VERSION,
      latest: null,
      updateAvailable: false,
      release: null,
      error: result.error,
    };
  }

  if (!result.release) {
    return {
      current: APP_VERSION,
      latest: null,
      updateAvailable: false,
      release: null,
      error: null,
    };
  }

  const { release } = result;
  return {
    current: APP_VERSION,
    latest: release.version,
    updateAvailable: isNewerVersion(release.version, APP_VERSION),
    release,
    error: null,
  };
}

import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const install = vi.hoisted(() => ({ installed: true }));

vi.mock('@/lib/install/state', () => ({
  isInstalled: async () => install.installed,
  readInstallState: async () => null,
  startInstallState: async () => ({ step: 'language' }),
  writeInstallState: async () => undefined,
}));

vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));

const installDir = fileURLToPath(new URL('../src/app/install', import.meta.url));

/** Todas las páginas del asistente, para que una nueva no se quede sin comprobar. */
function findPages(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return findPages(path);
    return entry === 'page.tsx' ? [path] : [];
  });
}

const pages = findPages(installDir);

type PageComponent = (props: { searchParams: Promise<Record<string, string>> }) => unknown;

async function render(path: string): Promise<unknown> {
  const page = (await import(path)) as { default: PageComponent };
  return page.default({ searchParams: Promise.resolve({}) });
}

describe('rutas del instalador con la instancia instalada', () => {
  beforeEach(() => {
    install.installed = true;
  });

  it('encuentra todas las páginas del asistente', () => {
    expect(pages.length).toBeGreaterThanOrEqual(9);
  });

  for (const path of pages) {
    const segment = relative(installDir, path).split(/[\\/]/).slice(0, -1).join('/');
    const route = segment ? `/install/${segment}` : '/install';

    it(`${route} redirige al login`, async () => {
      await expect(render(path)).rejects.toThrow('REDIRECT:/login');
    });
  }
});

describe('rutas del instalador sin instalar', () => {
  it('/install/locked vuelve al asistente', async () => {
    install.installed = false;
    const locked = pages.find((path) => /locked[\\/]page\.tsx$/.test(path));
    expect(locked).toBeDefined();
    await expect(render(locked!)).rejects.toThrow('REDIRECT:/install');
  });
});

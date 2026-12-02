import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { botModules, guildModules } from '../src/app/dashboard/modules';

const dashboard = resolve(import.meta.dirname, '../src/app/dashboard/[botId]');
const guildDir = resolve(dashboard, 'g/[guildId]');

describe('módulos de la barra lateral', () => {
  it('cada módulo de servidor anunciado tiene su página', () => {
    for (const module of guildModules) {
      expect(existsSync(resolve(guildDir, module.href, 'page.tsx')), module.href).toBe(true);
    }
  });

  it('cada página de servidor aparece en la barra lateral', () => {
    const pages = readdirSync(guildDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .filter((entry) => existsSync(resolve(guildDir, entry.name, 'page.tsx')))
      .map((entry) => entry.name)
      .sort();
    const announced = guildModules.map((module) => module.href).sort();
    expect(announced).toEqual(pages);
  });

  it('cada módulo de bot anunciado tiene su página', () => {
    for (const module of botModules) {
      expect(existsSync(resolve(dashboard, module.href, 'page.tsx')), module.key).toBe(true);
    }
  });

  it('no repite claves', () => {
    const keys = [...guildModules, ...botModules].map((module) => module.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

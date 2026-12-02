import { describe, expect, it } from 'vitest';
import { commands } from '@betterbot/discord';
import { registeredCommands } from '../src/commands';
import { levelFromXp, totalXpForLevel, xpForNextLevel } from '../src/levels/commands';
import { LOG_EVENTS, LOG_EVENT_LABELS } from '../src/logging/events';

describe('registro de comandos', () => {
  it('registra exactamente los comandos marcados como implementados', () => {
    const registered = registeredCommands()
      .map((command) => command.name)
      .sort();
    const implemented = commands
      .filter((command) => command.implemented)
      .map((command) => command.name)
      .sort();
    expect(registered).toEqual(implemented);
  });

  it('no duplica nombres', () => {
    const names = registeredCommands().map((command) => command.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('respeta el límite de Discord', () => {
    expect(registeredCommands().length).toBeLessThanOrEqual(100);
  });

  it('todos los comandos tienen nombre y descripción válidos', () => {
    for (const command of registeredCommands()) {
      expect(command.name).toMatch(/^[a-z0-9-]{1,32}$/);
      expect(command.description.length).toBeGreaterThan(0);
      expect(command.description.length).toBeLessThanOrEqual(100);
    }
  });
});

describe('progresión de niveles', () => {
  it('usa la fórmula de referencia', () => {
    expect(xpForNextLevel(0)).toBe(100);
    expect(xpForNextLevel(1)).toBe(155);
    expect(xpForNextLevel(2)).toBe(220);
  });

  it('calcula el nivel a partir de la experiencia total', () => {
    expect(levelFromXp(0).level).toBe(0);
    expect(levelFromXp(100).level).toBe(1);
    expect(levelFromXp(255).level).toBe(2);
  });

  it('indica el progreso dentro del nivel', () => {
    const progress = levelFromXp(150);
    expect(progress.level).toBe(1);
    expect(progress.current).toBe(50);
    expect(progress.needed).toBe(155);
  });

  it('la experiencia total acumulada es coherente', () => {
    expect(totalXpForLevel(0)).toBe(100);
    expect(totalXpForLevel(1)).toBe(255);
  });
});

describe('eventos de registro', () => {
  it('define una etiqueta para cada evento', () => {
    for (const key of Object.keys(LOG_EVENTS)) {
      expect(LOG_EVENT_LABELS[key], `falta la etiqueta de ${key}`).toBeDefined();
    }
  });

  it('los bits son potencias de dos y no se repiten', () => {
    const bits = Object.values(LOG_EVENTS);
    expect(new Set(bits).size).toBe(bits.length);
    for (const bit of bits) {
      expect((bit & (bit - 1)) === 0).toBe(true);
    }
  });
});

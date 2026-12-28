import { describe, expect, it } from 'vitest';
import { normalizeThemePreference, resolveTheme } from '@/lib/theme';

describe('resolveTheme', () => {
  it('respeta una preferencia explícita', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('sigue el sistema cuando la preferencia es system', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });
});

describe('normalizeThemePreference', () => {
  it('acepta valores válidos y descarta valores desconocidos', () => {
    expect(normalizeThemePreference('light')).toBe('light');
    expect(normalizeThemePreference('dark')).toBe('dark');
    expect(normalizeThemePreference('system')).toBe('system');
    expect(normalizeThemePreference('sepia')).toBe('system');
    expect(normalizeThemePreference(null)).toBe('system');
  });
});

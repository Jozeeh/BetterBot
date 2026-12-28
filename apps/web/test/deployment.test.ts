import { describe, expect, it } from 'vitest';
import {
  isOfficialRepoUrl,
  isValidReleaseTag,
  normalizeReleaseTag,
} from '../src/lib/update/deployment';

describe('detección de URL oficial', () => {
  it('acepta las URLs HTTPS del repositorio oficial', () => {
    expect(isOfficialRepoUrl('https://github.com/Jozeeh/BetterBot')).toBe(true);
    expect(isOfficialRepoUrl('https://github.com/Jozeeh/BetterBot.git')).toBe(true);
    expect(isOfficialRepoUrl('https://github.com/jozeeh/betterbot/')).toBe(true);
    expect(isOfficialRepoUrl('HTTPS://GITHUB.COM/JOZEEH/BETTERBOT')).toBe(true);
  });

  it('acepta las URLs SSH del repositorio oficial', () => {
    expect(isOfficialRepoUrl('git@github.com:Jozeeh/BetterBot')).toBe(true);
    expect(isOfficialRepoUrl('git@github.com:Jozeeh/BetterBot.git')).toBe(true);
  });

  it('rechaza otros repositorios y protocolos', () => {
    expect(isOfficialRepoUrl('https://github.com/otro/BetterBot')).toBe(false);
    expect(isOfficialRepoUrl('https://github.com/Jozeeh/Otro')).toBe(false);
    expect(isOfficialRepoUrl('http://github.com/Jozeeh/BetterBot')).toBe(false);
    expect(isOfficialRepoUrl('git@gitlab.com:Jozeeh/BetterBot.git')).toBe(false);
    expect(isOfficialRepoUrl('')).toBe(false);
  });
});

describe('validación de etiquetas de release', () => {
  it('acepta versiones semver simples y con pre-release', () => {
    expect(isValidReleaseTag('1.2.3')).toBe(true);
    expect(isValidReleaseTag('v1.2.3')).toBe(true);
    expect(isValidReleaseTag('1.0.0-beta.1')).toBe(true);
    expect(isValidReleaseTag('v2.0.0-rc.1')).toBe(true);
  });

  it('rechaza etiquetas que no son semver válidas', () => {
    expect(isValidReleaseTag('1.2')).toBe(false);
    expect(isValidReleaseTag('v1.2.3.4')).toBe(false);
    expect(isValidReleaseTag('latest')).toBe(false);
    expect(isValidReleaseTag('v1.2.3-')).toBe(false);
    expect(isValidReleaseTag('1.2.3+build')).toBe(false);
    expect(isValidReleaseTag(' v1.2.3 ')).toBe(false);
  });

  it('normaliza el prefijo v', () => {
    expect(normalizeReleaseTag('1.2.3')).toBe('v1.2.3');
    expect(normalizeReleaseTag('v1.2.3')).toBe('v1.2.3');
    expect(normalizeReleaseTag('1.0.0-beta.1')).toBe('v1.0.0-beta.1');
  });
});

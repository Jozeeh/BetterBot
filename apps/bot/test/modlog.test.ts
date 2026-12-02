import { describe, expect, it } from 'vitest';
import { buildCaseEmbed } from '../src/moderation/modlog';

describe('embed de caso para modlogs', () => {
  const base = {
    id: 'case-1',
    caseNumber: 7,
    action: 'ban',
    targetId: '200000000000000001',
    targetTag: 'usuario#0001',
    actorTag: 'mod#0001',
    reason: 'Incumplimiento de normas',
    duration: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
  };

  it('incluye el número de caso y la acción', () => {
    const embed = buildCaseEmbed(base).toJSON();
    expect(embed.title).toBe('Caso #7 · Baneo');
  });

  it('muestra el miembro y el moderador', () => {
    const embed = buildCaseEmbed(base).toJSON();
    const names = (embed.fields ?? []).map((field) => field.name);
    expect(names).toContain('Miembro');
    expect(names).toContain('Moderador');
    expect(names).toContain('Motivo');
  });

  it('usa Automod cuando no hay moderador', () => {
    const embed = buildCaseEmbed({ ...base, actorTag: null }).toJSON();
    const moderator = (embed.fields ?? []).find((field) => field.name === 'Moderador');
    expect(moderator?.value).toBe('Automod');
  });

  it('indica la duración cuando existe', () => {
    const embed = buildCaseEmbed({ ...base, action: 'timeout', duration: 3600 }).toJSON();
    const duration = (embed.fields ?? []).find((field) => field.name === 'Duración');
    expect(duration?.value).toBe('1 h');
  });

  it('omite la duración en castigos permanentes', () => {
    const embed = buildCaseEmbed(base).toJSON();
    const duration = (embed.fields ?? []).find((field) => field.name === 'Duración');
    expect(duration).toBeUndefined();
  });

  it('usa el identificador si no hay etiqueta del miembro', () => {
    const embed = buildCaseEmbed({ ...base, targetTag: null }).toJSON();
    const member = (embed.fields ?? []).find((field) => field.name === 'Miembro');
    expect(member?.value).toBe('200000000000000001');
  });
});

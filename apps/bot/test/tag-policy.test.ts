import { describe, expect, it } from 'vitest';
import { TAG_MANAGE_SUBCOMMANDS, tagDeniedReason } from '../src/content/tag-policy';

describe('política de uso de tags', () => {
  const member = { canManage: false, nsfwChannel: false };
  const moderator = { canManage: true, nsfwChannel: false };

  it('permite un tag sin restricciones a cualquier miembro', () => {
    expect(tagDeniedReason({ modOnly: false, nsfw: false }, member)).toBeNull();
  });

  it('reserva los tags de moderación a quien gestiona mensajes', () => {
    expect(tagDeniedReason({ modOnly: true, nsfw: false }, member)).toMatch(/moderadores/);
    expect(tagDeniedReason({ modOnly: true, nsfw: false }, moderator)).toBeNull();
  });

  it('limita los tags NSFW a canales NSFW, también para moderadores', () => {
    expect(tagDeniedReason({ modOnly: false, nsfw: true }, moderator)).toMatch(/NSFW/);
    expect(
      tagDeniedReason({ modOnly: false, nsfw: true }, { canManage: false, nsfwChannel: true }),
    ).toBeNull();
  });

  it('exige permisos para los subcomandos que modifican tags', () => {
    expect([...TAG_MANAGE_SUBCOMMANDS].sort()).toEqual([
      'borrar',
      'compartir',
      'crear',
      'dejar-de-compartir',
    ]);
    expect(TAG_MANAGE_SUBCOMMANDS.has('listar')).toBe(false);
    expect(TAG_MANAGE_SUBCOMMANDS.has('ver')).toBe(false);
  });
});

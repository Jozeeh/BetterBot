import { describe, expect, it } from 'vitest';
import { reactionRoleDescription } from '../src/roles/publish';

describe('mensaje publicado de reaction roles', () => {
  it('lista cada emoji con su rol y etiqueta', () => {
    const text = reactionRoleDescription('Elige tus roles', [
      { emoji: '⭐', roleId: '111111111111111111', label: 'Anuncios' },
      { emoji: 'gato:222222222222222222', roleId: '333333333333333333', label: null },
    ]);
    expect(text).toBe(
      'Elige tus roles\n\n⭐ <@&111111111111111111> — Anuncios\n<:gato:222222222222222222> <@&333333333333333333>',
    );
  });

  it('omite la descripción cuando no existe', () => {
    expect(
      reactionRoleDescription(null, [{ emoji: '⭐', roleId: '111111111111111111', label: null }]),
    ).toBe('⭐ <@&111111111111111111>');
  });
});

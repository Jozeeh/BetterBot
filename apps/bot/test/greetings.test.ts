import { describe, expect, it } from 'vitest';
import { renderGreeting } from '../src/welcome/events';

const target = {
  user: { id: '111111111111111111', username: 'ana' },
  guild: { id: '222222222222222222', name: 'Comunidad', memberCount: 42 },
};

describe('mensajes de bienvenida', () => {
  it('sustituye las variables que anuncia el panel', () => {
    expect(renderGreeting('Bienvenido {mention} a {server}', target)).toBe(
      'Bienvenido <@111111111111111111> a Comunidad',
    );
    expect(renderGreeting('{user} es el miembro {server(members)}', target)).toBe(
      'ana es el miembro 42',
    );
    expect(renderGreeting('id {user(id)}', target)).toBe('id 111111111111111111');
  });

  it('no envía nada cuando el resultado queda vacío', () => {
    expect(renderGreeting('   ', target)).toBeNull();
  });

  it('recorta el mensaje al límite de Discord', () => {
    expect(renderGreeting('a'.repeat(5000), target)?.length).toBe(2000);
  });
});

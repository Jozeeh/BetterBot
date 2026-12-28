import { describe, expect, it } from 'vitest';
import { buildBotAvatarUrl } from '../src/lib/discord/avatar';

describe('URL del avatar del bot', () => {
  it('usa PNG para los avatares estáticos', () => {
    expect(buildBotAvatarUrl({ id: '123', avatar: 'abc' })).toBe(
      'https://cdn.discordapp.com/avatars/123/abc.png?size=128',
    );
  });

  it('usa GIF para los avatares animados', () => {
    expect(buildBotAvatarUrl({ id: '123', avatar: 'a_abc' })).toBe(
      'https://cdn.discordapp.com/avatars/123/a_abc.gif?size=128',
    );
  });

  it('devuelve null si el bot no tiene avatar', () => {
    expect(buildBotAvatarUrl({ id: '123', avatar: null })).toBeNull();
    expect(buildBotAvatarUrl({ id: '123' })).toBeNull();
  });
});

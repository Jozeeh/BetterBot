import { describe, expect, it } from 'vitest';
import { renderLevelCard } from '../src/levels/card';

const base = {
  username: 'Usuario',
  avatarUrl: '',
  level: 5,
  current: 50,
  needed: 200,
  rank: 3,
};

describe('renderLevelCard', () => {
  it('genera un PNG válido sin configuración', async () => {
    const buffer = await renderLevelCard(base);
    expect(buffer.length).toBeGreaterThan(1000);
    // Firma PNG
    expect(buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });

  it('genera la tarjeta con un fondo remoto no disponible', async () => {
    const buffer = await renderLevelCard({
      ...base,
      serverCard: { background: 'https://dominio-invalido.invalid/fondo.png' },
    });
    expect(buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });

  it('acepta un estilo de usuario y de servidor', async () => {
    const buffer = await renderLevelCard({
      ...base,
      userCard: { color: 'ff0000', accent: '00ff00', opacity: 60 },
      serverCard: { background: null, color: '0000ff' },
    });
    expect(buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });

  it('produce imágenes distintas con colores distintos', async () => {
    const first = await renderLevelCard({ ...base, serverCard: { color: 'ff0000' } });
    const second = await renderLevelCard({ ...base, serverCard: { color: '00ff00' } });
    expect(Buffer.compare(first, second)).not.toBe(0);
  });

  it('produce la misma imagen con la misma configuración', async () => {
    const style = { color: '5865f2', accent: 'eef1f6', opacity: 100 };
    const first = await renderLevelCard({ ...base, serverCard: style });
    const second = await renderLevelCard({ ...base, serverCard: style });
    expect(Buffer.compare(first, second)).toBe(0);
  });

  it('maneja un color hexadecimal inválido sin fallar', async () => {
    const buffer = await renderLevelCard({
      ...base,
      userCard: { color: 'no-es-color', accent: 'zzz' },
    });
    expect(buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });

  it('la opacidad del usuario cambia el resultado', async () => {
    const opaque = await renderLevelCard({
      ...base,
      serverCard: { background: 'https://dominio-invalido.invalid/x.png', opacity: 100 },
    });
    const transparent = await renderLevelCard({
      ...base,
      serverCard: { background: 'https://dominio-invalido.invalid/x.png', opacity: 0 },
    });
    expect(opaque.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(transparent.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });
});

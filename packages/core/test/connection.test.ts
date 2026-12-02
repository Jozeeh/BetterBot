import { describe, expect, it } from 'vitest';
import { buildConnectionString, maskConnectionString } from '../src/database/connection.js';

describe('buildConnectionString', () => {
  it('genera una cadena de SQLite a partir de una ruta', () => {
    const url = buildConnectionString({ provider: 'sqlite', database: 'C:\\data\\bot.db' });
    expect(url).toBe('file:C:/data/bot.db');
  });

  it('genera una cadena de PostgreSQL con valores por defecto', () => {
    const url = buildConnectionString({
      provider: 'postgresql',
      host: 'localhost',
      database: 'betterbot',
      user: 'admin',
      password: 'secreto',
    });
    expect(url).toBe('postgresql://admin:secreto@localhost:5432/betterbot');
  });

  it('incluye el esquema y SSL en PostgreSQL cuando se solicitan', () => {
    const url = buildConnectionString({
      provider: 'postgresql',
      host: 'db.local',
      port: 6543,
      database: 'betterbot',
      user: 'admin',
      password: 'secreto',
      schema: 'public',
      ssl: true,
    });
    expect(url).toContain('schema=public');
    expect(url).toContain('sslmode=require');
  });

  it('genera una cadena de MySQL e incluye SSL', () => {
    const url = buildConnectionString({
      provider: 'mysql',
      host: 'db.local',
      database: 'betterbot',
      user: 'admin',
      password: 'secreto',
      ssl: true,
    });
    expect(url).toBe('mysql://admin:secreto@db.local:3306/betterbot?sslaccept=strict');
  });

  it('escapa caracteres especiales en las credenciales', () => {
    const url = buildConnectionString({
      provider: 'postgresql',
      host: 'localhost',
      database: 'betterbot',
      user: 'admin',
      password: 'p@ss:word',
    });
    expect(url).toContain('p%40ss%3Aword');
  });

  it('exige host y usuario en proveedores de red', () => {
    expect(() =>
      buildConnectionString({ provider: 'mysql', database: 'betterbot' }),
    ).toThrow();
  });
});

describe('maskConnectionString', () => {
  it('oculta la contraseña', () => {
    const masked = maskConnectionString('postgresql://admin:secreto@localhost:5432/betterbot');
    expect(masked).toBe('postgresql://admin:********@localhost:5432/betterbot');
  });

  it('deja intactas las cadenas sin credenciales', () => {
    const url = 'file:./data/bot.db';
    expect(maskConnectionString(url)).toBe(url);
  });
});

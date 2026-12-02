import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashPassword } from '../src/lib/auth/password';

interface StoredUser {
  id: string;
  email: string;
  username: string;
  passwordHash: string;
  isInstanceAdmin: boolean;
  locale: string;
  disabledAt: Date | null;
}

const store = vi.hoisted(() => ({ users: [] as StoredUser[] }));

const db = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(async ({ where }: { where: Partial<StoredUser> }) => {
      const [key, value] = Object.entries(where)[0] ?? [];
      return store.users.find((user) => user[key as keyof StoredUser] === value) ?? null;
    }),
    update: vi.fn(async () => ({})),
  },
  // Emula `LOWER(username) = ?` de la consulta SQL.
  $queryRaw: vi.fn(async (_strings: TemplateStringsArray, value: string) =>
    store.users.filter((user) => user.username.toLowerCase() === value).map(({ id }) => ({ id })),
  ),
}));

vi.mock('@betterbot/db/client', () => ({ prisma: db }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const { authenticate } = await import('../src/lib/auth/session');

const PASSWORD = 'Girasol#2026Verde';

beforeAll(async () => {
  const passwordHash = await hashPassword(PASSWORD);
  const base = { passwordHash, isInstanceAdmin: false, locale: 'es', disabledAt: null };
  store.users = [
    { ...base, id: 'u1', email: 'ana@betterbot.local', username: 'ana', isInstanceAdmin: true },
    { ...base, id: 'u2', email: 'legacy@betterbot.local', username: 'Jose.Admin' },
    {
      ...base,
      id: 'u3',
      email: 'off@betterbot.local',
      username: 'apagado',
      disabledAt: new Date(),
    },
  ];
});

beforeEach(() => {
  db.user.update.mockClear();
  db.$queryRaw.mockClear();
});

describe('authenticate', () => {
  it('acepta el correo sin distinguir mayúsculas', async () => {
    const result = await authenticate('  ANA@betterbot.local ', PASSWORD);
    expect(result).toMatchObject({ ok: true, user: { id: 'u1', isInstanceAdmin: true } });
    expect(db.user.update).toHaveBeenCalledOnce();
  });

  it('acepta el nombre de usuario', async () => {
    const result = await authenticate('ana', PASSWORD);
    expect(result).toMatchObject({ ok: true, user: { id: 'u1' } });
    expect(db.$queryRaw).not.toHaveBeenCalled();
  });

  it('acepta el usuario con otras mayúsculas', async () => {
    await expect(authenticate('ANA', PASSWORD)).resolves.toMatchObject({ ok: true });
  });

  it('encuentra usuarios antiguos guardados con mayúsculas', async () => {
    const result = await authenticate('jose.admin', PASSWORD);
    expect(result).toMatchObject({ ok: true, user: { id: 'u2', username: 'Jose.Admin' } });
  });

  it('rechaza una contraseña incorrecta', async () => {
    await expect(authenticate('ana', 'OtraClave#2026')).resolves.toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('devuelve el mismo error para un usuario inexistente', async () => {
    await expect(authenticate('nadie', PASSWORD)).resolves.toEqual({
      ok: false,
      reason: 'invalid',
    });
    await expect(authenticate('nadie@betterbot.local', PASSWORD)).resolves.toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('rechaza a un usuario deshabilitado por correo y por usuario', async () => {
    await expect(authenticate('off@betterbot.local', PASSWORD)).resolves.toEqual({
      ok: false,
      reason: 'disabled',
    });
    await expect(authenticate('apagado', PASSWORD)).resolves.toEqual({
      ok: false,
      reason: 'disabled',
    });
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it('un deshabilitado con contraseña errónea no revela que existe', async () => {
    await expect(authenticate('apagado', 'OtraClave#2026')).resolves.toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('rechaza un identificador vacío', async () => {
    await expect(authenticate('   ', PASSWORD)).resolves.toEqual({
      ok: false,
      reason: 'invalid',
    });
  });
});

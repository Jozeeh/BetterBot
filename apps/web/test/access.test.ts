import { beforeEach, describe, expect, it, vi } from 'vitest';
import { canWrite, normalizeAccessRole, resolveBotRole } from '../src/lib/auth/roles';

const db = vi.hoisted(() => ({
  bot: { findUnique: vi.fn() },
  guild: { findFirst: vi.fn() },
}));

const session = vi.hoisted(() => ({ current: null as null | Record<string, unknown> }));

vi.mock('@betterbot/db/client', () => ({ prisma: db }));

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

vi.mock('../src/lib/auth/session', () => ({
  getSessionUser: async () => session.current,
}));

const { accessibleBotsWhere, requireBotAccess, requireBotWrite, requireGuildWrite } = await import(
  '../src/lib/auth/bot-access'
);

const OWNER = 'u-owner';
const BOT = { id: 'bot-1', name: 'Bot', status: 'online', discordAppId: '123', ownerId: OWNER };

function sessionUser(id: string, isInstanceAdmin = false) {
  return { id, email: `${id}@x.local`, username: id, isInstanceAdmin, locale: 'es' };
}

/** Simula la consulta de Prisma: solo devuelve la fila de acceso del usuario pedido. */
function withAccess(rows: Array<{ userId: string; role: string }>) {
  db.bot.findUnique.mockImplementation(
    async (args: { where: { id: string }; select: { access: { where: { userId: string } } } }) => {
      if (args.where.id !== BOT.id) return null;
      const userId = args.select.access.where.userId;
      return {
        ...BOT,
        access: rows.filter((row) => row.userId === userId).map(({ role }) => ({ role })),
      };
    },
  );
}

describe('resolveBotRole', () => {
  const bot = { ownerId: OWNER };

  it('el administrador de la instancia tiene control total aunque no sea dueño', () => {
    expect(resolveBotRole({ id: 'admin', isInstanceAdmin: true }, bot, null)).toBe('owner');
  });

  it('el dueño tiene control total sin fila de acceso', () => {
    expect(resolveBotRole({ id: OWNER, isInstanceAdmin: false }, bot, null)).toBe('owner');
  });

  it('el dueño sigue siendo dueño aunque tenga una fila de solo lectura', () => {
    expect(resolveBotRole({ id: OWNER, isInstanceAdmin: false }, bot, { role: 'viewer' })).toBe(
      'owner',
    );
  });

  it('usa el rol de BotAccess para los demás usuarios', () => {
    const user = { id: 'u2', isInstanceAdmin: false };
    expect(resolveBotRole(user, bot, { role: 'admin' })).toBe('admin');
    expect(resolveBotRole(user, bot, { role: 'viewer' })).toBe('viewer');
  });

  it('sin fila de acceso no hay acceso', () => {
    expect(resolveBotRole({ id: 'u3', isInstanceAdmin: false }, bot, null)).toBeNull();
  });

  it('trata los roles desconocidos como solo lectura', () => {
    expect(normalizeAccessRole('superuser')).toBe('viewer');
    expect(resolveBotRole({ id: 'u2', isInstanceAdmin: false }, bot, { role: 'x' })).toBe('viewer');
  });

  it('solo el dueño y el administrador del bot pueden escribir', () => {
    expect(canWrite('owner')).toBe(true);
    expect(canWrite('admin')).toBe(true);
    expect(canWrite('viewer')).toBe(false);
    expect(canWrite(null)).toBe(false);
  });
});

describe('requireBotAccess y requireBotWrite', () => {
  beforeEach(() => {
    withAccess([
      { userId: 'u-admin-bot', role: 'admin' },
      { userId: 'u-viewer', role: 'viewer' },
    ]);
    db.guild.findFirst.mockResolvedValue({ id: 'g1', discordId: '999', name: 'G' });
  });

  it('redirige al login sin sesión', async () => {
    session.current = null;
    await expect(requireBotAccess(BOT.id)).rejects.toThrow('REDIRECT:/login');
  });

  it('administrador de la instancia: lectura y escritura', async () => {
    session.current = sessionUser('u-instance', true);
    const access = await requireBotWrite(BOT.id);
    expect(access.role).toBe('owner');
    expect(access.canWrite).toBe(true);
  });

  it('dueño: lectura y escritura', async () => {
    session.current = sessionUser(OWNER);
    const access = await requireBotWrite(BOT.id);
    expect(access.role).toBe('owner');
  });

  it('administrador del bot: lectura y escritura', async () => {
    session.current = sessionUser('u-admin-bot');
    const access = await requireBotWrite(BOT.id);
    expect(access.role).toBe('admin');
    await expect(requireGuildWrite(BOT.id, '999')).resolves.toMatchObject({ role: 'admin' });
  });

  it('viewer: puede leer pero se rechaza cualquier escritura', async () => {
    session.current = sessionUser('u-viewer');
    const access = await requireBotAccess(BOT.id);
    expect(access.role).toBe('viewer');
    expect(access.canWrite).toBe(false);
    await expect(requireBotWrite(BOT.id)).rejects.toThrow('solo lectura');
    await expect(requireGuildWrite(BOT.id, '999')).rejects.toThrow('solo lectura');
  });

  it('sin acceso: 404, como si el bot no existiera', async () => {
    session.current = sessionUser('u-stranger');
    await expect(requireBotAccess(BOT.id)).rejects.toThrow('NOT_FOUND');
    await expect(requireBotWrite(BOT.id)).rejects.toThrow('NOT_FOUND');
  });

  it('bot inexistente: 404 incluso para el administrador de la instancia', async () => {
    session.current = sessionUser('u-instance', true);
    await expect(requireBotAccess('otro')).rejects.toThrow('NOT_FOUND');
  });
});

describe('accessibleBotsWhere', () => {
  it('el administrador de la instancia ve todos los bots', () => {
    expect(accessibleBotsWhere({ id: 'a', isInstanceAdmin: true })).toEqual({});
  });

  it('los demás ven los propios y los compartidos con ellos', () => {
    expect(accessibleBotsWhere({ id: 'u1', isInstanceAdmin: false })).toEqual({
      OR: [{ ownerId: 'u1' }, { access: { some: { userId: 'u1' } } }],
    });
  });
});

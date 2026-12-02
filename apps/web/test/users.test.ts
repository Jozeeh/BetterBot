import { describe, expect, it } from 'vitest';
import { checkAdminChange, normalizeUserInput } from '../src/lib/users/validation';

const valid = {
  email: ' Nuevo@BetterBot.local ',
  username: 'Moderador_1',
  displayName: '  Moderación ',
  password: 'Girasol#2026Verde',
  isInstanceAdmin: false,
};

describe('normalizeUserInput', () => {
  it('normaliza correo y usuario a minúsculas', () => {
    const result = normalizeUserInput(valid, { requirePassword: true });
    expect(result).toEqual({
      ok: true,
      data: {
        email: 'nuevo@betterbot.local',
        username: 'moderador_1',
        displayName: 'Moderación',
        password: 'Girasol#2026Verde',
        isInstanceAdmin: false,
      },
    });
  });

  it('exige la política de contraseñas del instalador al crear', () => {
    const result = normalizeUserInput({ ...valid, password: 'corta' }, { requirePassword: true });
    expect(result.ok).toBe(false);
    const empty = normalizeUserInput({ ...valid, password: '' }, { requirePassword: true });
    expect(empty.ok).toBe(false);
  });

  it('al editar, una contraseña vacía conserva la actual', () => {
    const result = normalizeUserInput({ ...valid, password: '' }, { requirePassword: false });
    expect(result).toMatchObject({ ok: true, data: { password: null } });
  });

  it('al editar, una contraseña débil se rechaza', () => {
    const result = normalizeUserInput({ ...valid, password: 'abc' }, { requirePassword: false });
    expect(result.ok).toBe(false);
  });

  it('rechaza correos y usuarios con formato inválido', () => {
    const result = normalizeUserInput(
      { ...valid, email: 'sin-arroba', username: 'a b' },
      { requirePassword: true },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toHaveLength(2);
    }
  });
});

describe('checkAdminChange', () => {
  const admin = { id: 'a2', isInstanceAdmin: true, disabledAt: null };

  it('impide actuar sobre la propia cuenta', () => {
    for (const change of ['delete', 'disable', 'demote'] as const) {
      expect(
        checkAdminChange({
          change,
          actorId: 'a1',
          target: { ...admin, id: 'a1' },
          activeAdminCount: 3,
        }),
      ).not.toBeNull();
    }
  });

  it('impide quitar al último administrador activo', () => {
    expect(
      checkAdminChange({ change: 'delete', actorId: 'a1', target: admin, activeAdminCount: 1 }),
    ).toMatch(/al menos un administrador/);
  });

  it('permite quitar un administrador si quedan otros', () => {
    expect(
      checkAdminChange({ change: 'delete', actorId: 'a1', target: admin, activeAdminCount: 2 }),
    ).toBeNull();
  });

  it('permite eliminar usuarios normales o administradores ya deshabilitados', () => {
    expect(
      checkAdminChange({
        change: 'delete',
        actorId: 'a1',
        target: { id: 'u', isInstanceAdmin: false, disabledAt: null },
        activeAdminCount: 1,
      }),
    ).toBeNull();
    expect(
      checkAdminChange({
        change: 'delete',
        actorId: 'a1',
        target: { ...admin, disabledAt: new Date() },
        activeAdminCount: 1,
      }),
    ).toBeNull();
  });
});

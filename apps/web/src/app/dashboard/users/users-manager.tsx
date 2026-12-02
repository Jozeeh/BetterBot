'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Badge, Button, Input, Select } from '@betterbot/ui';
import { BOT_ACCESS_ROLES, BOT_ROLE_LABELS, type BotAccessRole } from '@/lib/auth/roles';
import {
  createUser,
  deleteUser,
  grantBotAccess,
  revokeBotAccess,
  setUserDisabled,
  updateUser,
  type UserActionResult,
} from './actions';

export interface ManagedUser {
  id: string;
  email: string;
  username: string;
  displayName: string | null;
  isInstanceAdmin: boolean;
  disabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  ownedBots: Array<{ id: string; name: string }>;
  access: Array<{ botId: string; botName: string; role: BotAccessRole }>;
}

export interface ManagedBot {
  id: string;
  name: string;
  ownerId: string;
}

interface FormState {
  email: string;
  username: string;
  displayName: string;
  password: string;
  isInstanceAdmin: boolean;
}

const EMPTY_FORM: FormState = {
  email: '',
  username: '',
  displayName: '',
  password: '',
  isInstanceAdmin: false,
};

const ROLE_HINTS: Record<BotAccessRole, string> = {
  admin: 'Gestiona el bot por completo',
  viewer: 'Solo puede consultar',
};

function formatDate(value: string | null): string {
  if (!value) {
    return 'Nunca';
  }
  return new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );
}

function Feedback({ result }: { result: UserActionResult | null }) {
  if (!result || result.ok) {
    return null;
  }
  return (
    <Alert variant="danger">
      <p>{result.error ?? 'No se pudo completar la operación'}</p>
      {result.issues && result.issues.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {result.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
    </Alert>
  );
}

function UserFields({
  idPrefix,
  form,
  onChange,
  passwordRequired,
  lockAdmin,
}: {
  idPrefix: string;
  form: FormState;
  onChange: (next: FormState) => void;
  passwordRequired: boolean;
  lockAdmin?: boolean;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input
        id={`${idPrefix}-email`}
        label="Correo electrónico"
        type="email"
        required
        autoComplete="off"
        value={form.email}
        onChange={(event) => onChange({ ...form, email: event.target.value })}
      />
      <Input
        id={`${idPrefix}-username`}
        label="Nombre de usuario"
        required
        autoComplete="off"
        autoCapitalize="none"
        hint="De 3 a 32 caracteres. Se guarda en minúsculas."
        value={form.username}
        onChange={(event) => onChange({ ...form, username: event.target.value })}
      />
      <Input
        id={`${idPrefix}-display`}
        label="Nombre visible"
        autoComplete="off"
        value={form.displayName}
        onChange={(event) => onChange({ ...form, displayName: event.target.value })}
      />
      <Input
        id={`${idPrefix}-password`}
        label={passwordRequired ? 'Contraseña' : 'Contraseña nueva'}
        type="password"
        required={passwordRequired}
        autoComplete="new-password"
        hint={
          passwordRequired
            ? 'Mínimo 12 caracteres con mayúsculas, minúsculas, números y símbolos.'
            : 'Déjala vacía para conservar la actual.'
        }
        value={form.password}
        onChange={(event) => onChange({ ...form, password: event.target.value })}
      />
      <label className="flex items-center gap-2 text-sm text-text-primary sm:col-span-2">
        <input
          type="checkbox"
          checked={form.isInstanceAdmin}
          disabled={lockAdmin}
          onChange={(event) => onChange({ ...form, isInstanceAdmin: event.target.checked })}
        />
        Administrador de la instancia
        <span className="text-xs text-text-muted">
          (acceso total a todos los bots y a esta página)
        </span>
      </label>
    </div>
  );
}

function CreateUserForm() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UserActionResult | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const response = await createUser(form);
    setResult(response);
    setBusy(false);
    if (response.ok) {
      setForm(EMPTY_FORM);
      router.refresh();
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border border-border-subtle bg-surface-raised p-6"
    >
      <div>
        <h2 className="text-sm font-medium text-text-primary">Nuevo usuario</h2>
        <p className="mt-1 text-xs text-text-muted">
          Después de crearlo, asígnale los bots que podrá gestionar.
        </p>
      </div>
      <UserFields idPrefix="new" form={form} onChange={setForm} passwordRequired />
      <Feedback result={result} />
      {result?.ok && <Alert variant="success">Usuario creado</Alert>}
      <div className="flex justify-end">
        <Button type="submit" loading={busy}>
          Crear usuario
        </Button>
      </div>
    </form>
  );
}

function BotAccessEditor({ user, bots }: { user: ManagedUser; bots: ManagedBot[] }) {
  const router = useRouter();
  const [botId, setBotId] = useState('');
  const [role, setRole] = useState<BotAccessRole>('viewer');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UserActionResult | null>(null);

  const assigned = new Set(user.access.map((entry) => entry.botId));
  const available = bots.filter((bot) => bot.ownerId !== user.id && !assigned.has(bot.id));

  async function run(action: () => Promise<UserActionResult>) {
    setBusy(true);
    const response = await action();
    setResult(response);
    setBusy(false);
    if (response.ok) {
      router.refresh();
    }
  }

  if (user.isInstanceAdmin) {
    return (
      <p className="text-xs text-text-muted">
        Como administrador de la instancia tiene acceso total a todos los bots.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {user.ownedBots.length > 0 && (
        <p className="text-xs text-text-secondary">
          Propietario de: {user.ownedBots.map((bot) => bot.name).join(', ')}
        </p>
      )}

      {user.access.length === 0 ? (
        <p className="text-xs text-text-muted">Sin bots asignados.</p>
      ) : (
        <ul className="divide-y divide-border-subtle rounded-md border border-border-subtle">
          {user.access.map((entry) => (
            <li key={entry.botId} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-sm text-text-primary">
                {entry.botName}
              </span>
              <select
                aria-label={`Rol en ${entry.botName}`}
                value={entry.role}
                disabled={busy}
                onChange={(event) =>
                  run(() =>
                    grantBotAccess(user.id, entry.botId, event.target.value as BotAccessRole),
                  )
                }
                className="h-8 rounded-md border border-border-strong bg-surface px-2 text-xs text-text-primary"
              >
                {BOT_ACCESS_ROLES.map((value) => (
                  <option key={value} value={value}>
                    {BOT_ROLE_LABELS[value]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => revokeBotAccess(user.id, entry.botId))}
                className="text-xs text-danger hover:opacity-80 disabled:opacity-50"
              >
                Quitar acceso
              </button>
            </li>
          ))}
        </ul>
      )}

      {available.length > 0 && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1">
            <Select
              id={`${user.id}-bot`}
              label="Bot"
              value={botId}
              onChange={(event) => setBotId(event.target.value)}
            >
              <option value="">Elige un bot</option>
              {available.map((bot) => (
                <option key={bot.id} value={bot.id}>
                  {bot.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-40">
            <Select
              id={`${user.id}-role`}
              label="Rol"
              hint={ROLE_HINTS[role]}
              value={role}
              onChange={(event) => setRole(event.target.value as BotAccessRole)}
            >
              {BOT_ACCESS_ROLES.map((value) => (
                <option key={value} value={value}>
                  {BOT_ROLE_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>
          <Button
            type="button"
            variant="secondary"
            loading={busy}
            disabled={!botId}
            onClick={() =>
              run(async () => {
                const response = await grantBotAccess(user.id, botId, role);
                if (response.ok) {
                  setBotId('');
                }
                return response;
              })
            }
            className="mb-[1.375rem]"
          >
            Asignar
          </Button>
        </div>
      )}

      <Feedback result={result} />
    </div>
  );
}

function UserCard({
  user,
  bots,
  isSelf,
}: {
  user: ManagedUser;
  bots: ManagedBot[];
  isSelf: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<FormState>({
    email: user.email,
    username: user.username,
    displayName: user.displayName ?? '',
    password: '',
    isInstanceAdmin: user.isInstanceAdmin,
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UserActionResult | null>(null);

  async function run(action: () => Promise<UserActionResult>, onSuccess?: () => void) {
    setBusy(true);
    const response = await action();
    setResult(response);
    setBusy(false);
    if (response.ok) {
      onSuccess?.();
      router.refresh();
    }
  }

  return (
    <li className="space-y-4 rounded-lg border border-border-subtle bg-surface-raised p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-text-primary">
            <span className="truncate">{user.displayName || user.username}</span>
            {isSelf && <Badge>Tú</Badge>}
            {user.isInstanceAdmin && <Badge tone="success">Administrador</Badge>}
            <Badge tone={user.disabled ? 'danger' : 'neutral'}>
              {user.disabled ? 'Deshabilitado' : 'Activo'}
            </Badge>
          </p>
          <p className="mt-1 truncate text-xs text-text-secondary">
            @{user.username} · {user.email}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            Último acceso: {formatDate(user.lastLoginAt)} · Alta: {formatDate(user.createdAt)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setEditing((value) => !value);
              setResult(null);
            }}
          >
            {editing ? 'Cerrar' : 'Editar'}
          </Button>
          {!isSelf && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={busy}
              onClick={() => run(() => setUserDisabled(user.id, !user.disabled))}
            >
              {user.disabled ? 'Habilitar' : 'Deshabilitar'}
            </Button>
          )}
          {!isSelf && (
            <Button
              type="button"
              size="sm"
              variant="danger"
              loading={busy}
              onClick={() => {
                if (
                  window.confirm(
                    `¿Eliminar la cuenta de ${user.username}? Esta acción no se puede deshacer.`,
                  )
                ) {
                  void run(() => deleteUser(user.id));
                }
              }}
            >
              Eliminar
            </Button>
          )}
        </div>
      </div>

      {editing && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () => updateUser(user.id, form),
              () => {
                setForm((current) => ({ ...current, password: '' }));
                setEditing(false);
              },
            );
          }}
          className="space-y-4 border-t border-border-subtle pt-4"
        >
          <UserFields
            idPrefix={user.id}
            form={form}
            onChange={setForm}
            passwordRequired={false}
            lockAdmin={isSelf}
          />
          <div className="flex justify-end">
            <Button type="submit" loading={busy}>
              Guardar cambios
            </Button>
          </div>
        </form>
      )}

      <Feedback result={result} />

      <div className="border-t border-border-subtle pt-4">
        <h3 className="mb-2 text-xs font-medium uppercase tracking-widest text-text-muted">
          Bots asignados
        </h3>
        <BotAccessEditor user={user} bots={bots} />
      </div>
    </li>
  );
}

export function UsersManager({
  currentUserId,
  users,
  bots,
}: {
  currentUserId: string;
  users: ManagedUser[];
  bots: ManagedBot[];
}) {
  return (
    <div className="space-y-6">
      <CreateUserForm />
      <ul className="space-y-4">
        {users.map((user) => (
          <UserCard key={user.id} user={user} bots={bots} isSelf={user.id === currentUserId} />
        ))}
      </ul>
    </div>
  );
}

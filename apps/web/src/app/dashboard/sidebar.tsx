'use client';

import Link from 'next/link';
import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, ChevronRight, LogOut, Menu, Server, Users, X } from 'lucide-react';
import { ThemeToggle } from '@/components/theme-toggle';
import { botModules, guildModules, type ModuleDefinition } from './modules';

export interface SidebarGuild {
  discordId: string;
  name: string;
  iconUrl: string | null;
}

export interface SidebarBot {
  id: string;
  name: string;
  status: string;
  avatarUrl: string | null;
  guilds: SidebarGuild[];
}

/** Iniciales para cuando no hay imagen disponible. */
function initials(value: string): string {
  const parts = value.trim().split(/\s+/);
  if (parts.length >= 2 && parts[0] && parts[1]) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return value.slice(0, 2).toUpperCase();
}

function GuildAvatar({ guild }: { guild: SidebarGuild }) {
  if (guild.iconUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={guild.iconUrl}
        alt=""
        width={20}
        height={20}
        className="size-5 shrink-0 rounded-full object-cover"
      />
    );
  }

  return (
    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-overlay text-[9px] font-medium text-text-secondary">
      {initials(guild.name)}
    </span>
  );
}

export function DashboardSidebar({
  user,
  bots,
}: {
  user: { username: string; isInstanceAdmin: boolean };
  bots: SidebarBot[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [botMenu, setBotMenu] = useState(false);
  const [guildMenu, setGuildMenu] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  // El contexto se deriva de la ruta: es la fuente de verdad de la navegación.
  const botMatch = pathname.match(/^\/dashboard\/([^/]+)/);
  const guildMatch = pathname.match(/^\/dashboard\/[^/]+\/g\/([^/]+)/);

  // `bots` y `users` son rutas propias del panel, no identificadores de bot.
  const activeBotId =
    botMatch?.[1] && botMatch[1] !== 'bots' && botMatch[1] !== 'users' ? botMatch[1] : null;
  const activeBot = bots.find((bot) => bot.id === activeBotId) ?? null;
  const guilds = activeBot?.guilds ?? [];
  const activeGuildId = guildMatch?.[1] ?? null;
  const activeGuild = guilds.find((guild) => guild.discordId === activeGuildId) ?? null;

  function closeAll() {
    setOpen(false);
    setBotMenu(false);
    setGuildMenu(false);
  }

  function isActive(href: string): boolean {
    if (!activeBotId) {
      return false;
    }

    const base = activeGuildId
      ? `/dashboard/${activeBotId}/g/${activeGuildId}`
      : `/dashboard/${activeBotId}`;

    if (href === '') {
      return pathname === base;
    }

    return pathname === `${base}/${href}`;
  }

  function toggle(key: string) {
    setExpanded((current) => ({ ...current, [key]: !current[key] }));
  }

  function renderModule(module: ModuleDefinition, base: string) {
    const Icon = module.icon;
    const href = `${base}/${module.href}`;
    const active = isActive(module.href);
    const hasChildren = Boolean(module.children?.length);
    const isOpen = expanded[module.key] ?? active;

    return (
      <li key={module.key}>
        <div className="flex items-center">
          <Link
            href={href}
            onClick={closeAll}
            className={[
              'flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-2 text-sm transition-colors',
              active
                ? 'bg-accent-soft text-text-primary'
                : 'text-text-secondary hover:bg-surface-overlay hover:text-text-primary',
            ].join(' ')}
          >
            <Icon size={15} className="shrink-0" />
            <span className="truncate">{module.label}</span>
          </Link>

          {hasChildren && (
            <button
              type="button"
              onClick={() => toggle(module.key)}
              aria-label={isOpen ? 'Contraer' : 'Expandir'}
              aria-expanded={isOpen}
              className="ml-1 flex size-7 shrink-0 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-surface-overlay hover:text-text-primary"
            >
              {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </button>
          )}
        </div>

        {hasChildren && isOpen && (
          <ul className="mt-0.5 ml-4 space-y-0.5 border-l border-border-subtle pl-2">
            {module.children?.map((child) => (
              <li key={child.key}>
                <Link
                  href={`${href}${child.query ?? ''}`}
                  onClick={closeAll}
                  className="block truncate rounded px-2 py-1.5 text-xs text-text-muted transition-colors hover:bg-surface-overlay hover:text-text-secondary"
                >
                  {child.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Abrir menú"
        className="fixed left-4 top-4 z-50 flex size-10 items-center justify-center rounded-md border border-border-strong bg-surface-raised text-text-secondary lg:hidden"
      >
        {open ? <X size={18} /> : <Menu size={18} />}
      </button>

      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-overlay-scrim lg:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={[
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border-subtle bg-surface-raised transition-transform',
          'lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        ].join(' ')}
      >
        <div className="flex items-center gap-2 border-b border-border-subtle px-4 py-4">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-xs font-bold text-white">
            BB
          </span>
          <span className="text-sm font-semibold tracking-tight text-text-primary">BetterBot</span>
        </div>

        <div className="space-y-2 border-b border-border-subtle px-3 py-3">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setBotMenu((value) => !value);
                setGuildMenu(false);
              }}
              className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm text-text-primary transition-colors hover:bg-surface-overlay"
            >
              <span className="flex min-w-0 items-center gap-2">
                {activeBot?.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeBot.avatarUrl}
                    alt=""
                    width={24}
                    height={24}
                    className="size-6 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-overlay text-[10px] font-medium text-text-secondary">
                    {activeBot ? initials(activeBot.name) : '--'}
                  </span>
                )}
                <span className="truncate">{activeBot?.name ?? 'Selecciona un bot'}</span>
              </span>
              <ChevronDown size={14} className="shrink-0 text-text-muted" />
            </button>

            {botMenu && (
              <ul className="mt-1 max-h-64 overflow-y-auto rounded-md border border-border-strong bg-surface p-1">
                {bots.length === 0 && (
                  <li className="px-2 py-1.5 text-xs text-text-muted">Sin bots</li>
                )}
                {bots.map((bot) => (
                  <li key={bot.id}>
                    <button
                      type="button"
                      onClick={() => {
                        closeAll();
                        router.push(`/dashboard/${bot.id}`);
                      }}
                      className={[
                        'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors',
                        bot.id === activeBotId
                          ? 'bg-accent-soft text-text-primary'
                          : 'text-text-secondary hover:bg-surface-overlay',
                      ].join(' ')}
                    >
                      {bot.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={bot.avatarUrl}
                          alt=""
                          width={16}
                          height={16}
                          className="size-4 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span
                          className={[
                            'size-1.5 shrink-0 rounded-full',
                            bot.status === 'online'
                              ? 'bg-success'
                              : bot.status === 'error'
                                ? 'bg-danger'
                                : 'bg-text-muted',
                          ].join(' ')}
                        />
                      )}
                      <span className="truncate">{bot.name}</span>
                    </button>
                  </li>
                ))}
                <li className="mt-1 border-t border-border-subtle pt-1">
                  <Link
                    href="/dashboard"
                    onClick={closeAll}
                    className="block rounded px-2 py-1.5 text-xs text-accent hover:bg-surface-overlay"
                  >
                    Gestionar bots
                  </Link>
                </li>
              </ul>
            )}
          </div>

          {activeBotId && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setGuildMenu((value) => !value);
                  setBotMenu(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm text-text-primary transition-colors hover:bg-surface-overlay"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {activeGuild ? (
                    <GuildAvatar guild={activeGuild} />
                  ) : (
                    <Server size={14} className="shrink-0 text-text-muted" />
                  )}
                  <span className="truncate">{activeGuild?.name ?? 'Selecciona un servidor'}</span>
                </span>
                <ChevronDown size={14} className="shrink-0 text-text-muted" />
              </button>

              {guildMenu && (
                <ul className="mt-1 max-h-64 overflow-y-auto rounded-md border border-border-strong bg-surface p-1">
                  {guilds.length === 0 && (
                    <li className="px-2 py-1.5 text-xs text-text-muted">
                      El bot no está en ningún servidor
                    </li>
                  )}
                  {guilds.map((guild) => (
                    <li key={guild.discordId}>
                      <button
                        type="button"
                        onClick={() => {
                          closeAll();
                          router.push(`/dashboard/${activeBotId}/g/${guild.discordId}`);
                        }}
                        className={[
                          'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors',
                          guild.discordId === activeGuildId
                            ? 'bg-accent-soft text-text-primary'
                            : 'text-text-secondary hover:bg-surface-overlay',
                        ].join(' ')}
                      >
                        <GuildAvatar guild={guild} />
                        <span className="truncate">{guild.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <nav className="sidebar-scroll flex-1 overflow-y-auto px-3 py-3">
          {activeBotId && (
            <>
              <p className="mb-1 px-2 text-[10px] uppercase tracking-widest text-text-muted">Bot</p>
              <ul className="mb-4 space-y-0.5">
                {botModules.map((module) => {
                  const Icon = module.icon;
                  const href = `/dashboard/${activeBotId}${module.href ? `/${module.href}` : ''}`;
                  const active = isActive(module.href);

                  return (
                    <li key={module.key}>
                      <Link
                        href={href}
                        onClick={closeAll}
                        className={[
                          'flex items-center gap-2.5 rounded-md px-2 py-2 text-sm transition-colors',
                          active
                            ? 'bg-accent-soft text-text-primary'
                            : 'text-text-secondary hover:bg-surface-overlay hover:text-text-primary',
                        ].join(' ')}
                      >
                        <Icon size={15} className="shrink-0" />
                        <span className="truncate">{module.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {activeBotId && activeGuildId && (
            <>
              <p className="mb-1 px-2 text-[10px] uppercase tracking-widest text-text-muted">
                Servidor
              </p>
              <ul className="space-y-0.5">
                {guildModules.map((module) =>
                  renderModule(module, `/dashboard/${activeBotId}/g/${activeGuildId}`),
                )}
              </ul>
            </>
          )}

          {!activeBotId && (
            <p className="px-2 text-xs text-text-muted">Selecciona un bot para ver sus módulos.</p>
          )}
        </nav>

        <div className="border-t border-border-subtle px-3 py-3">
          {user.isInstanceAdmin && (
            <Link
              href="/dashboard/users"
              onClick={closeAll}
              className={[
                'mb-2 flex items-center gap-2.5 rounded-md px-2 py-2 text-sm transition-colors',
                pathname.startsWith('/dashboard/users')
                  ? 'bg-accent-soft text-text-primary'
                  : 'text-text-secondary hover:bg-surface-overlay hover:text-text-primary',
              ].join(' ')}
            >
              <Users size={15} className="shrink-0" />
              <span className="truncate">Usuarios</span>
            </Link>
          )}
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs text-text-muted">Tema</span>
            <ThemeToggle />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-xs text-text-secondary">{user.username}</span>
            <form action="/api/logout" method="post">
              <button
                type="submit"
                aria-label="Cerrar sesión"
                className="flex size-8 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-surface-overlay hover:text-danger"
              >
                <LogOut size={15} />
              </button>
            </form>
          </div>
        </div>
      </aside>
    </>
  );
}

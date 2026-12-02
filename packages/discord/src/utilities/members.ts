export interface MemberDumpEntry {
  id: string;
  displayName: string;
  joinedAt: number;
  createdAt: number;
  bot: boolean;
}

export type MemberDumpMode =
  | 'youngest'
  | 'oldest'
  | 'newusers'
  | 'oldusers'
  | 'joinfirst'
  | 'joinlast';

export interface MemberDumpResult {
  entries: MemberDumpEntry[];
  total: number;
  truncated: boolean;
}

/**
 * Selecciona y ordena miembros según el criterio pedido.
 *
 * - `youngest` / `oldest`: antigüedad de la **cuenta** de Discord.
 * - `newusers` / `oldusers`: fecha de **entrada** al servidor.
 * - `joinfirst` / `joinlast`: puesto en el orden de entrada.
 */
export function dumpMembers(
  members: MemberDumpEntry[],
  mode: MemberDumpMode,
  limit = 10,
): MemberDumpResult {
  const pool = members.filter((member) => !member.bot);
  const ordered = [...pool];

  switch (mode) {
    case 'youngest':
      ordered.sort((left, right) => right.createdAt - left.createdAt);
      break;
    case 'oldest':
      ordered.sort((left, right) => left.createdAt - right.createdAt);
      break;
    case 'newusers':
      ordered.sort((left, right) => right.joinedAt - left.joinedAt);
      break;
    case 'oldusers':
      ordered.sort((left, right) => left.joinedAt - right.joinedAt);
      break;
    case 'joinfirst':
      ordered.sort((left, right) => left.joinedAt - right.joinedAt);
      break;
    case 'joinlast':
      ordered.sort((left, right) => right.joinedAt - left.joinedAt);
      break;
    default:
      break;
  }

  const safeLimit = Math.max(1, Math.min(limit, 100));

  return {
    entries: ordered.slice(0, safeLimit),
    total: pool.length,
    truncated: ordered.length > safeLimit,
  };
}

/** Posición de entrada de un miembro dentro del servidor (1 = primero). */
export function joinPosition(members: MemberDumpEntry[], memberId: string): number | null {
  const ordered = [...members].sort((left, right) => left.joinedAt - right.joinedAt);
  const index = ordered.findIndex((member) => member.id === memberId);
  return index === -1 ? null : index + 1;
}

/** Formatea una marca de tiempo como fecha relativa para los listados. */
export function relativeDate(timestamp: number, now = Date.now()): string {
  const diff = Math.max(0, now - timestamp);
  const minutes = Math.floor(diff / 60_000);

  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `hace ${minutes} min`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;

  const days = Math.floor(hours / 24);
  if (days < 30) return `hace ${days} d`;

  const months = Math.floor(days / 30);
  if (months < 12) {
    return `hace ${months} ${months === 1 ? 'mes' : 'meses'}`;
  }

  const years = Math.floor(days / 365);
  return `hace ${years} ${years === 1 ? 'año' : 'años'}`;
}

/** Construye el bloque de texto del listado, respetando el límite de Discord. */
export function formatMemberList(
  result: MemberDumpResult,
  now = Date.now(),
  maxLength = 1900,
): string {
  if (result.entries.length === 0) {
    return 'No hay miembros que mostrar.';
  }

  const lines = result.entries.map((entry, index) => {
    const position = index + 1;
    return `**${position}.** ${entry.displayName} · ${relativeDate(entry.joinedAt, now)}`;
  });

  let body = lines.join('\n');

  if (body.length > maxLength) {
    body = body.slice(0, maxLength - 3) + '…';
  }

  return body;
}

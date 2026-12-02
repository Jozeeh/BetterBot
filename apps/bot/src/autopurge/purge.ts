const INVITE_PATTERN = /(?:discord\.(?:gg|com\/invite)|discordapp\.com\/invite)\/[a-z0-9-]+/i;
const LINK_PATTERN = /https?:\/\//i;

/** Discord solo permite borrado masivo de mensajes con menos de 14 días. */
export const BULK_DELETE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

/** Margen mínimo para no borrar mensajes recién enviados. */
export const MIN_AGE_MS = 60_000;

export interface PurgeCandidate {
  id: string;
  createdAt: number;
  content: string;
  authorBot: boolean;
  attachmentCount: number;
  pinned: boolean;
}

export type PurgeMessageType = 'all' | 'humans' | 'bots' | 'links' | 'invites' | 'attachments';

export function matchesPurgeType(messageType: string, message: PurgeCandidate): boolean {
  switch (messageType) {
    case 'humans':
      return !message.authorBot;
    case 'bots':
      return message.authorBot;
    case 'links':
      return LINK_PATTERN.test(message.content);
    case 'invites':
      return INVITE_PATTERN.test(message.content);
    case 'attachments':
      return message.attachmentCount > 0;
    default:
      return true;
  }
}

export interface PurgePlan {
  /** Mensajes que se pueden borrar con `bulkDelete`. */
  bulk: string[];
  /** Mensajes antiguos que requieren borrado individual. */
  individual: string[];
  /** Mensajes que se conservan por ser recientes o fijados. */
  kept: number;
}

/**
 * Decide qué mensajes borrar. Conserva los más recientes hasta `keepLast`, nunca
 * borra mensajes fijados y separa los que superan el límite de borrado masivo.
 */
export function planPurge(
  candidates: PurgeCandidate[],
  messageType: string,
  keepLast: number,
  now = Date.now(),
): PurgePlan {
  const ordered = [...candidates].sort((left, right) => right.createdAt - left.createdAt);
  const protectedIds = new Set(
    ordered.slice(0, Math.max(0, keepLast)).map((message) => message.id),
  );

  const bulk: string[] = [];
  const individual: string[] = [];
  let kept = 0;

  for (const message of ordered) {
    if (message.pinned || protectedIds.has(message.id)) {
      kept += 1;
      continue;
    }

    if (!matchesPurgeType(messageType, message)) {
      continue;
    }

    if (now - message.createdAt < MIN_AGE_MS) {
      kept += 1;
      continue;
    }

    if (now - message.createdAt <= BULK_DELETE_MAX_AGE_MS) {
      bulk.push(message.id);
    } else {
      individual.push(message.id);
    }
  }

  return { bulk, individual, kept };
}

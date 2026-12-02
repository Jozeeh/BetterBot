import { DiscordLimits } from '../limits';

export interface RolePair {
  emoji?: string;
  roleId: string;
  label?: string;
  style?: 'reaction' | 'button' | 'select';
  position?: number;
}

export interface DistributionPlan {
  /** Reacciones que se pueden colocar en un solo mensaje (máximo 20). */
  reactions: RolePair[];
  /** Pares que deben ir en mensajes adicionales. */
  overflow: RolePair[][];
  /** Pares que se muestran como menú desplegable. */
  select: RolePair[];
}

/**
 * Reparte los pares de roles entre reacciones y menús para respetar los límites
 * de Discord. Un mensaje admite 20 reacciones distintas; los pares restantes se
 * agrupan en mensajes adicionales o en menús de selección.
 */
export function planDistribution(pairs: RolePair[], useSelect = false): DistributionPlan {
  const reactions: RolePair[] = [];
  const overflow: RolePair[][] = [];
  const select: RolePair[] = [];

  const reactionPairs = useSelect ? pairs.filter((pair) => pair.style === 'reaction') : pairs;

  const selectPairs = useSelect ? pairs.filter((pair) => pair.style !== 'reaction') : [];

  for (let index = 0; index < reactionPairs.length; index += 1) {
    const pair = reactionPairs[index];
    if (!pair) {
      continue;
    }

    if (reactions.length < DiscordLimits.reactionsPerMessage) {
      reactions.push(pair);
      continue;
    }

    const bucketIndex = Math.floor(
      (index - DiscordLimits.reactionsPerMessage) / DiscordLimits.reactionsPerMessage,
    );
    const bucket = overflow[bucketIndex] ?? [];
    bucket.push(pair);
    overflow[bucketIndex] = bucket;
  }

  const maxSelectable = DiscordLimits.selectOptions * DiscordLimits.componentRows;
  select.push(...selectPairs.slice(0, maxSelectable));

  for (const pair of selectPairs.slice(maxSelectable)) {
    overflow.push([pair]);
  }

  return { reactions, overflow, select };
}

/** Comprueba si los pares caben en un solo mensaje sin repartir. */
export function fitsSingleMessage(pairs: RolePair[], useSelect = false): boolean {
  if (useSelect) {
    const limit =
      DiscordLimits.reactionsPerMessage + DiscordLimits.selectOptions * DiscordLimits.componentRows;
    return pairs.length <= limit;
  }
  return pairs.length <= DiscordLimits.reactionsPerMessage;
}

export function totalMessages(pairs: RolePair[], useSelect = false): number {
  const plan = planDistribution(pairs, useSelect);
  return 1 + plan.overflow.length;
}

/**
 * Convierte un emoji personalizado a su representación de mensaje. Los emojis
 * personalizados necesitan el formato `nombre:id` para que Discord los resuelva.
 */
export function normalizeEmoji(input: string): string | null {
  const value = input.trim();

  if (/^\p{Extended_Pictographic}$/u.test(value)) {
    return value;
  }

  const custom = value.match(/^<a?:([a-zA-Z0-9_]+):(\d+)>$/);
  if (custom) {
    return `${custom[1]}:${custom[2]}`;
  }

  const bare = value.match(/^([a-zA-Z0-9_]+):(\d+)$/);
  if (bare) {
    return `${bare[1]}:${bare[2]}`;
  }

  return null;
}

export function isCustomEmoji(value: string): boolean {
  return /^\d+$/.test(value.split(':')[1] ?? '');
}

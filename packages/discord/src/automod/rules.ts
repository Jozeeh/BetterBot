export type AutomodRuleKey =
  | 'spam'
  | 'mentionSpam'
  | 'attachmentSpam'
  | 'linkSpam'
  | 'inviteSpam'
  | 'censor'
  | 'caps'
  | 'honeypot'
  | 'mediaOnly';

export type PunishmentType =
  | 'delete'
  | 'warn'
  | 'mute'
  | 'timeout'
  | 'kick'
  | 'ban'
  | 'message'
  | 'dm'
  | 'defer';

export interface Punishment {
  type: PunishmentType;
  /** Duración en segundos para mute, timeout y ban temporales. */
  durationS?: number;
  /** Texto del aviso cuando el castigo lo requiere. */
  text?: string;
}

export interface AutomodRuleDefinition {
  key: AutomodRuleKey;
  label: string;
  description: string;
  /** Indica si la regla necesita un umbral numérico. */
  threshold?: { label: string; unit: string; default: number; min: number; max: number };
  /** Indica si la regla usa el intervalo de tiempo. */
  window?: boolean;
  /** Indica si la regla mantiene una lista de valores. */
  list?: boolean;
}

export const automodRules: AutomodRuleDefinition[] = [
  {
    key: 'spam',
    label: 'Spam de mensajes',
    description: 'Actúa cuando un miembro envía demasiados mensajes en un intervalo.',
    threshold: { label: 'Mensajes', unit: 'por intervalo', default: 5, min: 1, max: 50 },
    window: true,
  },
  {
    key: 'mentionSpam',
    label: 'Menciones masivas',
    description: 'Actúa cuando un mensaje menciona a demasiados usuarios o roles.',
    threshold: { label: 'Menciones', unit: 'por mensaje', default: 5, min: 1, max: 50 },
  },
  {
    key: 'attachmentSpam',
    label: 'Spam de adjuntos',
    description: 'Actúa cuando se envían demasiados archivos en un intervalo.',
    threshold: { label: 'Adjuntos', unit: 'por intervalo', default: 3, min: 1, max: 20 },
    window: true,
  },
  {
    key: 'linkSpam',
    label: 'Enlaces no permitidos',
    description: 'Elimina enlaces que no estén en la lista blanca.',
    list: true,
  },
  {
    key: 'inviteSpam',
    label: 'Invitaciones de Discord',
    description: 'Elimina invitaciones a otros servidores.',
  },
  {
    key: 'censor',
    label: 'Palabras prohibidas',
    description: 'Elimina mensajes que contengan alguna palabra de la lista.',
    list: true,
  },
  {
    key: 'caps',
    label: 'Exceso de mayúsculas',
    description: 'Actúa cuando un mensaje supera el porcentaje de mayúsculas indicado.',
    threshold: { label: 'Porcentaje', unit: '% de mayúsculas', default: 70, min: 50, max: 100 },
  },
  {
    key: 'honeypot',
    label: 'Canal trampa',
    description: 'Sanciona a quien escriba en un canal marcado como trampa.',
  },
  {
    key: 'mediaOnly',
    label: 'Solo multimedia',
    description: 'Elimina los mensajes sin imágenes ni enlaces en los canales indicados.',
  },
];

export function getRule(key: string): AutomodRuleDefinition | undefined {
  return automodRules.find((rule) => rule.key === key);
}

export const punishmentLabels: Record<PunishmentType, string> = {
  delete: 'Eliminar el mensaje',
  warn: 'Advertir al miembro',
  mute: 'Silenciar',
  timeout: 'Aislar temporalmente',
  kick: 'Expulsar',
  ban: 'Banear',
  message: 'Enviar aviso en el canal',
  dm: 'Enviar mensaje privado',
  defer: 'Enviar al canal de moderación',
};

export function isPunishmentType(value: string): value is PunishmentType {
  return value in punishmentLabels;
}

/**
 * Convierte la cadena almacenada en la base de datos a una lista de castigos.
 * Un valor inválido se descarta en lugar de romper la configuración.
 */
export function parsePunishments(raw: string): Punishment[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (entry): entry is Punishment =>
        typeof entry === 'object' &&
        entry !== null &&
        'type' in entry &&
        typeof (entry as Punishment).type === 'string' &&
        isPunishmentType((entry as Punishment).type),
    );
  } catch {
    return [];
  }
}

export function serializePunishments(punishments: Punishment[]): string {
  return JSON.stringify(punishments);
}

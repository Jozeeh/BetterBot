export interface MessageSnapshot {
  content: string;
  attachmentCount: number;
  mentionCount: number;
  roleMentionCount: number;
  authorId: string;
  channelId: string;
  timestamp: number;
  isBot: boolean;
}

export interface EnabledRule {
  key: string;
  threshold?: number;
  windowSeconds?: number;
  values?: string[];
}

export interface Violation {
  rule: string;
  reason: string;
  detail?: string;
}

const INVITE_PATTERN = /(?:discord\.(?:gg|com\/invite)|discordapp\.com\/invite)\/[a-z0-9-]+/i;
const LINK_PATTERN = /https?:\/\/([^\s/]+)/gi;

const SAFE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'svg',
  'bmp',
  'tif',
  'tiff',
  'webp',
  'mp4',
  'mov',
  'mp3',
  'flac',
  'wav',
  'pdf',
  'txt',
]);

export function extractDomains(content: string): string[] {
  const domains: string[] = [];
  for (const match of content.matchAll(LINK_PATTERN)) {
    const host = match[1];
    if (host) {
      domains.push(host.toLowerCase().replace(/^www\./, ''));
    }
  }
  return domains;
}

export function containsInvite(content: string): boolean {
  return INVITE_PATTERN.test(content);
}

/**
 * Comprueba si un dominio está permitido. Una entrada de la lista blanca admite
 * subdominios, de modo que `ejemplo.com` permite `cdn.ejemplo.com`.
 */
export function matchesDomain(host: string, allowed: string): boolean {
  const normalized = host.toLowerCase().replace(/^www\./, '');
  const entry = allowed
    .toLowerCase()
    .replace(/^www\./, '')
    .trim();
  return normalized === entry || normalized.endsWith(`.${entry}`);
}

export function capsRatio(content: string): number {
  const letters = content.replace(/[^\p{L}]/gu, '');
  if (letters.length < 10) {
    return 0;
  }
  const upper = letters.replace(/[^\p{Lu}]/gu, '').length;
  return (upper / letters.length) * 100;
}

export function containsWord(content: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(^|\\W)${escaped}($|\\W)`, 'i');
  return pattern.test(content);
}

export function unsafeAttachments(extensions: string[]): string[] {
  return extensions.filter((extension) => !SAFE_EXTENSIONS.has(extension.toLowerCase()));
}

export function isSafeAttachment(filename: string): boolean {
  const parts = filename.split('.');
  const extension = parts.length > 1 ? (parts[parts.length - 1] ?? '') : '';
  return SAFE_EXTENSIONS.has(extension.toLowerCase());
}

export interface EvaluationInput {
  message: MessageSnapshot;
  rules: EnabledRule[];
  recentMessages: MessageSnapshot[];
  whitelisted: boolean;
}

/**
 * Evalúa un mensaje contra las reglas activas. Las reglas que dependen de un
 * intervalo reciben el historial reciente del mismo autor en el canal.
 */
export function evaluateMessage(input: EvaluationInput): Violation[] {
  const { message, rules, recentMessages, whitelisted } = input;

  if (whitelisted || message.isBot) {
    return [];
  }

  const violations: Violation[] = [];

  for (const rule of rules) {
    switch (rule.key) {
      case 'spam': {
        const limit = rule.threshold ?? 5;
        const windowMs = (rule.windowSeconds ?? 10) * 1000;
        const recent = recentMessages.filter(
          (entry) =>
            entry.authorId === message.authorId &&
            entry.channelId === message.channelId &&
            message.timestamp - entry.timestamp <= windowMs,
        );
        if (recent.length >= limit) {
          violations.push({
            rule: 'spam',
            reason: `${recent.length} mensajes en ${rule.windowSeconds ?? 10} s`,
          });
        }
        break;
      }

      case 'mentionSpam': {
        const limit = rule.threshold ?? 5;
        const total = message.mentionCount + message.roleMentionCount;
        if (total >= limit) {
          violations.push({ rule: 'mentionSpam', reason: `${total} menciones en un mensaje` });
        }
        break;
      }

      case 'attachmentSpam': {
        const limit = rule.threshold ?? 3;
        if (message.attachmentCount >= limit) {
          violations.push({
            rule: 'attachmentSpam',
            reason: `${message.attachmentCount} adjuntos en un mensaje`,
          });
        }
        break;
      }

      case 'linkSpam': {
        const allowed = rule.values ?? [];
        const domains = extractDomains(message.content);
        const blocked = domains.filter(
          (domain) => !allowed.some((entry) => matchesDomain(domain, entry)),
        );
        if (blocked.length > 0) {
          violations.push({ rule: 'linkSpam', reason: 'enlace no permitido', detail: blocked[0] });
        }
        break;
      }

      case 'inviteSpam': {
        if (containsInvite(message.content)) {
          violations.push({ rule: 'inviteSpam', reason: 'invitación a otro servidor' });
        }
        break;
      }

      case 'censor': {
        const words = rule.values ?? [];
        const found = words.find((word) => containsWord(message.content, word));
        if (found) {
          violations.push({ rule: 'censor', reason: 'palabra prohibida', detail: found });
        }
        break;
      }

      case 'caps': {
        const limit = rule.threshold ?? 70;
        const ratio = capsRatio(message.content);
        if (ratio >= limit) {
          violations.push({ rule: 'caps', reason: `${Math.round(ratio)}% de mayúsculas` });
        }
        break;
      }

      default:
        break;
    }
  }

  return violations;
}

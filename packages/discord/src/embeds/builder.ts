import { DiscordLimits } from '../limits';

export interface EmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface EmbedDraft {
  title?: string | null;
  description?: string | null;
  color?: string | number | null;
  url?: string | null;
  author?: { name: string; iconUrl?: string | null } | null;
  footer?: { text: string; iconUrl?: string | null } | null;
  thumbnail?: string | null;
  image?: string | null;
  fields?: EmbedField[];
  timestamp?: string | null;
}

export interface EmbedIssue {
  path: string;
  message: string;
}

export interface EmbedValidation {
  ok: boolean;
  issues: EmbedIssue[];
  /** Suma de caracteres que Discord cuenta para el límite global. */
  characters: number;
}

const HEX_PATTERN = /^#?[0-9a-f]{6}$/i;
const URL_PATTERN = /^https?:\/\/\S+$/i;

/**
 * Valida un embed contra los límites reales de Discord. Devuelve todos los
 * problemas encontrados en lugar de detenerse en el primero, para que el editor
 * pueda señalarlos a la vez.
 */
export function validateEmbed(draft: EmbedDraft): EmbedValidation {
  const issues: EmbedIssue[] = [];

  const title = draft.title ?? '';
  const description = draft.description ?? '';
  const fields = draft.fields ?? [];

  if (title.length > DiscordLimits.embedTitle) {
    issues.push({
      path: 'title',
      message: `El título supera ${DiscordLimits.embedTitle} caracteres`,
    });
  }

  if (description.length > DiscordLimits.embedDescription) {
    issues.push({
      path: 'description',
      message: `La descripción supera ${DiscordLimits.embedDescription} caracteres`,
    });
  }

  if (fields.length > DiscordLimits.embedFields) {
    issues.push({
      path: 'fields',
      message: `Un embed admite ${DiscordLimits.embedFields} campos como máximo`,
    });
  }

  fields.forEach((field, index) => {
    if (!field.name.trim()) {
      issues.push({ path: `fields.${index}.name`, message: 'El campo necesita un nombre' });
    } else if (field.name.length > DiscordLimits.embedFieldName) {
      issues.push({
        path: `fields.${index}.name`,
        message: `El nombre del campo supera ${DiscordLimits.embedFieldName} caracteres`,
      });
    }

    if (!field.value.trim()) {
      issues.push({ path: `fields.${index}.value`, message: 'El campo necesita un valor' });
    } else if (field.value.length > DiscordLimits.embedFieldValue) {
      issues.push({
        path: `fields.${index}.value`,
        message: `El valor del campo supera ${DiscordLimits.embedFieldValue} caracteres`,
      });
    }
  });

  if (draft.footer && draft.footer.text.length > DiscordLimits.embedFooter) {
    issues.push({
      path: 'footer.text',
      message: `El pie supera ${DiscordLimits.embedFooter} caracteres`,
    });
  }

  if (draft.author && draft.author.name.length > DiscordLimits.embedAuthor) {
    issues.push({
      path: 'author.name',
      message: `El autor supera ${DiscordLimits.embedAuthor} caracteres`,
    });
  }

  if (draft.color !== undefined && draft.color !== null && draft.color !== '') {
    const color = String(draft.color);
    if (!HEX_PATTERN.test(color)) {
      issues.push({ path: 'color', message: 'El color debe ser hexadecimal, por ejemplo 5865f2' });
    }
  }

  for (const [path, value] of [
    ['url', draft.url],
    ['image', draft.image],
    ['thumbnail', draft.thumbnail],
    ['footer.iconUrl', draft.footer?.iconUrl],
    ['author.iconUrl', draft.author?.iconUrl],
  ] as const) {
    if (value && !URL_PATTERN.test(value)) {
      issues.push({ path, message: 'La dirección debe empezar por http o https' });
    }
  }

  if (title.length === 0 && description.length === 0 && fields.length === 0) {
    issues.push({
      path: 'content',
      message: 'El embed necesita al menos un título, una descripción o un campo',
    });
  }

  const characters = countEmbedCharacters(draft);

  if (characters > DiscordLimits.embedTotal) {
    issues.push({
      path: 'total',
      message: `El embed suma ${characters} caracteres y el máximo es ${DiscordLimits.embedTotal}`,
    });
  }

  return { ok: issues.length === 0, issues, characters };
}

/**
 * Cuenta los caracteres como Discord: título, descripción, nombres y valores de
 * campos, autor y pie. No cuenta URLss ni colores.
 */
export function countEmbedCharacters(draft: EmbedDraft): number {
  let total = (draft.title ?? '').length + (draft.description ?? '').length;

  total += (draft.author?.name ?? '').length;
  total += (draft.footer?.text ?? '').length;

  for (const field of draft.fields ?? []) {
    total += field.name.length + field.value.length;
  }

  return total;
}

/** Normaliza el color a un número que Discord acepta. */
export function toColorNumber(value: string | number | null | undefined): number | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.max(0, Math.min(value, 0xffffff)) : null;
  }

  const normalized = value.replace('#', '');
  return HEX_PATTERN.test(normalized) ? Number.parseInt(normalized, 16) : null;
}

/** Convierte un número de color a su representación hexadecimal. */
export function toColorHex(value: number | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return `#${Math.max(0, Math.min(value, 0xffffff)).toString(16).padStart(6, '0')}`;
}

/**
 * Convierte el borrador al JSON que espera la API de Discord, descartando los
 * campos vacíos y aplicando el formato de color.
 */
export function toDiscordEmbed(draft: EmbedDraft): Record<string, unknown> {
  const embed: Record<string, unknown> = {};

  if (draft.title?.trim()) embed.title = draft.title.trim();
  if (draft.description?.trim()) embed.description = draft.description.trim();
  if (draft.url?.trim()) embed.url = draft.url.trim();

  const color = toColorNumber(draft.color);
  if (color !== null) embed.color = color;

  if (draft.author?.name.trim()) {
    embed.author = {
      name: draft.author.name.trim(),
      ...(draft.author.iconUrl ? { icon_url: draft.author.iconUrl } : {}),
    };
  }

  if (draft.footer?.text.trim()) {
    embed.footer = {
      text: draft.footer.text.trim(),
      ...(draft.footer.iconUrl ? { icon_url: draft.footer.iconUrl } : {}),
    };
  }

  if (draft.thumbnail?.trim()) embed.thumbnail = { url: draft.thumbnail.trim() };
  if (draft.image?.trim()) embed.image = { url: draft.image.trim() };
  if (draft.timestamp) embed.timestamp = draft.timestamp;

  const fields = (draft.fields ?? []).filter((field) => field.name.trim() && field.value.trim());
  if (fields.length > 0) {
    embed.fields = fields.map((field) => ({
      name: field.name.trim(),
      value: field.value.trim(),
      inline: field.inline ?? false,
    }));
  }

  return embed;
}

/**
 * Lee un JSON pegado por el usuario y lo valida. Admite tanto el objeto del
 * embed como un mensaje completo con la clave `embeds`.
 */
export function parseEmbedJson(raw: string): {
  ok: boolean;
  draft?: EmbedDraft;
  errors: string[];
} {
  const errors: string[] = [];
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : 'JSON no válido'],
    };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, errors: ['El JSON debe ser un objeto'] };
  }

  const record = parsed as Record<string, unknown>;

  if (Array.isArray(record.embeds)) {
    const first = record.embeds[0];
    if (typeof first !== 'object' || first === null) {
      return { ok: false, errors: ['El primer embed del arreglo no es válido'] };
    }
    return { ok: true, draft: normalizeDraft(first as Record<string, unknown>), errors };
  }

  return { ok: true, draft: normalizeDraft(record), errors };
}

/** Adapta las claves de la API (`inline`, `icon_url`, `url` en imágenes). */
function normalizeDraft(record: Record<string, unknown>): EmbedDraft {
  const fields = Array.isArray(record.fields)
    ? record.fields
        .filter(
          (field): field is Record<string, unknown> => typeof field === 'object' && field !== null,
        )
        .map((field) => ({
          name: String(field.name ?? ''),
          value: String(field.value ?? ''),
          inline: Boolean(field.inline),
        }))
    : [];

  const pickUrl = (value: unknown): string | null => {
    if (typeof value === 'string') return value;
    if (typeof value === 'object' && value !== null && 'url' in value) {
      const url = (value as { url?: unknown }).url;
      return typeof url === 'string' ? url : null;
    }
    return null;
  };

  const author = record.author as { name?: unknown; icon_url?: unknown } | undefined;
  const footer = record.footer as { text?: unknown; icon_url?: unknown } | undefined;

  return {
    title: typeof record.title === 'string' ? record.title : null,
    description: typeof record.description === 'string' ? record.description : null,
    color:
      typeof record.color === 'number'
        ? toColorHex(record.color)
        : typeof record.color === 'string'
          ? record.color
          : null,
    url: typeof record.url === 'string' ? record.url : null,
    author: author
      ? {
          name: String(author.name ?? ''),
          iconUrl: typeof author.icon_url === 'string' ? author.icon_url : null,
        }
      : null,
    footer: footer
      ? {
          text: String(footer.text ?? ''),
          iconUrl: typeof footer.icon_url === 'string' ? footer.icon_url : null,
        }
      : null,
    thumbnail: pickUrl(record.thumbnail),
    image: pickUrl(record.image),
    fields,
    timestamp: typeof record.timestamp === 'string' ? record.timestamp : null,
  };
}

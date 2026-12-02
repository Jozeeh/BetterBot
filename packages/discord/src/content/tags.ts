export interface TagLookupEntry {
  name: string;
  aliases: string[];
}

/**
 * Resuelve el nombre escrito por el usuario al tag real.
 *
 * El orden de preferencia es: nombre exacto del tag, luego alias. Si un alias
 * coincide con el nombre de otro tag, gana el tag para que los alias nunca
 * oculten un tag existente.
 *
 * Devuelve `null` cuando no hay coincidencia.
 */
export function resolveTagName(
  requested: string,
  tags: TagLookupEntry[],
): { tagName: string; viaAlias: boolean } | null {
  const target = requested.trim().toLowerCase();

  if (target.length === 0) {
    return null;
  }

  const direct = tags.find((tag) => tag.name.toLowerCase() === target);
  if (direct) {
    return { tagName: direct.name, viaAlias: false };
  }

  const byAlias = tags.find((tag) => tag.aliases.some((alias) => alias.toLowerCase() === target));
  if (byAlias) {
    return { tagName: byAlias.name, viaAlias: true };
  }

  return null;
}

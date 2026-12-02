export interface TagRestrictions {
  modOnly: boolean;
  nsfw: boolean;
}

export interface TagInvoker {
  /** El miembro puede gestionar mensajes en el canal. */
  canManage: boolean;
  /** El canal donde se invoca está marcado como NSFW. */
  nsfwChannel: boolean;
}

/**
 * Decide si un miembro puede ejecutar un tag. Devuelve el motivo del rechazo o
 * `null` cuando está permitido.
 */
export function tagDeniedReason(tag: TagRestrictions, invoker: TagInvoker): string | null {
  if (tag.modOnly && !invoker.canManage) {
    return 'Ese tag solo pueden usarlo los moderadores.';
  }
  if (tag.nsfw && !invoker.nsfwChannel) {
    return 'Ese tag solo puede usarse en canales NSFW.';
  }
  return null;
}

/** Subcomandos de `/tag` que modifican datos y requieren gestionar mensajes. */
export const TAG_MANAGE_SUBCOMMANDS = new Set([
  'crear',
  'borrar',
  'compartir',
  'dejar-de-compartir',
]);

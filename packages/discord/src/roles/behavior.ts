export type ReactionRoleType =
  | 'normal'
  | 'unique'
  | 'verify'
  | 'drop'
  | 'binding'
  | 'reversed'
  | 'temp'
  | 'lock';

export interface ReactionRoleBehavior {
  /** Permite tener un solo rol de este mensaje a la vez. */
  singleChoice: boolean;
  /** Solo permite añadir roles, nunca quitarlos. */
  addOnly: boolean;
  /** Solo permite quitar roles, nunca añadirlos. */
  removeOnly: boolean;
  /** Al añadir un rol se quitan los demás del mensaje. */
  swap: boolean;
  /** El rol se retira automáticamente tras un tiempo. */
  temporary: boolean;
  /** El mensaje no admite cambios mientras está bloqueado. */
  locked: boolean;
}

const behaviors: Record<ReactionRoleType, ReactionRoleBehavior> = {
  normal: {
    singleChoice: false,
    addOnly: false,
    removeOnly: false,
    swap: false,
    temporary: false,
    locked: false,
  },
  unique: {
    singleChoice: true,
    addOnly: false,
    removeOnly: false,
    swap: true,
    temporary: false,
    locked: false,
  },
  verify: {
    singleChoice: false,
    addOnly: true,
    removeOnly: false,
    swap: false,
    temporary: false,
    locked: false,
  },
  drop: {
    singleChoice: false,
    addOnly: false,
    removeOnly: true,
    swap: false,
    temporary: false,
    locked: false,
  },
  binding: {
    singleChoice: true,
    addOnly: true,
    removeOnly: false,
    swap: false,
    temporary: false,
    locked: false,
  },
  reversed: {
    singleChoice: false,
    addOnly: false,
    removeOnly: false,
    swap: true,
    temporary: false,
    locked: false,
  },
  temp: {
    singleChoice: false,
    addOnly: false,
    removeOnly: false,
    swap: false,
    temporary: true,
    locked: false,
  },
  lock: {
    singleChoice: false,
    addOnly: false,
    removeOnly: false,
    swap: false,
    temporary: false,
    locked: true,
  },
};

export const reactionRoleTypes = Object.keys(behaviors) as ReactionRoleType[];

export function behaviorFor(type: string): ReactionRoleBehavior {
  return behaviors[type as ReactionRoleType] ?? behaviors.normal;
}

export function isReactionRoleType(value: string): value is ReactionRoleType {
  return value in behaviors;
}

export interface InteractionInput {
  type: string;
  currentRoleIds: string[];
  targetRoleId: string;
  selectedRoleIds: string[];
  roleLimit?: number | null;
}

export interface InteractionPlan {
  add: string[];
  remove: string[];
  ignored: boolean;
  reason?: string;
}

/**
 * Decide qué roles añadir y quitar ante una interacción con un mensaje de
 * reaction roles. Devuelve arrays vacíos cuando la acción no debe aplicarse.
 */
export function planRoleChange(input: InteractionInput): InteractionPlan {
  const behavior = behaviorFor(input.type);

  if (behavior.locked) {
    return { add: [], remove: [], ignored: true, reason: 'El mensaje está bloqueado' };
  }

  const has = input.currentRoleIds.includes(input.targetRoleId);

  if (behavior.removeOnly && !has) {
    return { add: [], remove: [], ignored: true, reason: 'Solo permite retirar roles' };
  }

  if (behavior.addOnly && has) {
    return { add: [], remove: [], ignored: true, reason: 'Solo permite añadir roles' };
  }

  const adding = !has;
  const add: string[] = [];
  const remove: string[] = [];

  if (adding) {
    if (input.roleLimit && input.currentRoleIds.length >= input.roleLimit) {
      return {
        add: [],
        remove: [],
        ignored: true,
        reason: `Alcanzaste el límite de ${input.roleLimit} roles en este mensaje`,
      };
    }

    add.push(input.targetRoleId);

    if (behavior.swap) {
      for (const roleId of input.currentRoleIds) {
        if (roleId !== input.targetRoleId) {
          remove.push(roleId);
        }
      }
    }
  } else {
    remove.push(input.targetRoleId);
  }

  return { add, remove, ignored: false };
}

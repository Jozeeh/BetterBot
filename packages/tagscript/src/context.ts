export interface TagContext {
  /** Argumentos escritos tras el tag. */
  args: string;
  /** Mensaje completo que invocó el tag. */
  message: string;
  /** Menciona al autor. */
  mention: string;
  /** Veces que se ha usado el tag. */
  uses: number;
  /** Marca de tiempo en segundos. */
  unix: number;
  /** Identificador del autor. */
  userId: string;
  /** Nombre del autor. */
  userName: string;
  /** Identificador del canal. */
  channelId: string;
  /** Nombre del canal. */
  channelName: string;
  /** Identificador del servidor. */
  serverId: string;
  /** Nombre del servidor. */
  serverName: string;
  /** Número de miembros del servidor. */
  memberCount: number;
  /** Colores asignados durante la ejecución. */
  color?: string;
}

export function createContext(partial: Partial<TagContext> = {}): TagContext {
  return {
    args: '',
    message: '',
    mention: '',
    uses: 0,
    unix: Math.floor(Date.now() / 1000),
    userId: '',
    userName: '',
    channelId: '',
    channelName: '',
    serverId: '',
    serverName: '',
    memberCount: 0,
    ...partial,
  };
}

export interface ExecutionLimits {
  /** Máximo de bloques ejecutados. */
  maxBlocks: number;
  /** Longitud máxima de la salida. */
  maxOutput: number;
}

export const DEFAULT_LIMITS: ExecutionLimits = {
  maxBlocks: 2000,
  maxOutput: 8000,
};

export interface ExecutionResult {
  output: string;
  /** Mensajes que el tag solicita enviar aparte. */
  sideEffects: SideEffect[];
  exceeded: boolean;
}

export type SideEffect =
  | { type: 'delete' }
  | { type: 'react'; emoji: string }
  | { type: 'send'; content: string }
  | { type: 'dm'; content: string }
  | { type: 'redirect'; target: string }
  | { type: 'require'; condition: string };

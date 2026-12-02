export interface DatabaseTarget {
  provider: 'postgresql' | 'mysql' | 'sqlite';
  url: string;
}

export interface ConnectionCheck {
  ok: boolean;
  provider: string;
  serverVersion?: string;
  message: string;
}

/**
 * Construye la cadena de conexión a partir de parámetros del instalador.
 * Cada proveedor usa un formato distinto, por eso se centraliza aquí.
 */
export function buildConnectionString(params: {
  provider: DatabaseTarget['provider'];
  host?: string;
  port?: number;
  database: string;
  user?: string;
  password?: string;
  ssl?: boolean;
  schema?: string;
}): string {
  const { provider, database } = params;

  if (provider === 'sqlite') {
    return `file:${database.replace(/\\/g, '/')}`;
  }

  if (!params.host || !params.user) {
    throw new Error('El proveedor seleccionado requiere host y usuario');
  }

  const credentials = params.password
    ? `${encodeURIComponent(params.user)}:${encodeURIComponent(params.password)}`
    : encodeURIComponent(params.user);

  if (provider === 'postgresql') {
    const port = params.port ?? 5432;
    const schema = params.schema ? `?schema=${encodeURIComponent(params.schema)}` : '';
    const ssl = params.ssl ? (schema ? '&sslmode=require' : '?sslmode=require') : '';
    return `postgresql://${credentials}@${params.host}:${port}/${database}${schema}${ssl}`;
  }

  const port = params.port ?? 3306;
  const ssl = params.ssl ? '?sslaccept=strict' : '';
  return `mysql://${credentials}@${params.host}:${port}/${database}${ssl}`;
}

/**
 * Enmascara una cadena de conexión para mostrarla en registros o en la interfaz.
 */
export function maskConnectionString(url: string): string {
  return url.replace(/:\/\/([^:]+):([^@]+)@/, '://$1:********@');
}

export interface DatabaseProbe {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  version(): Promise<string | undefined>;
}

/**
 * Verifica la conexión usando el sondeo provisto por la aplicación que llama.
 * La implementación concreta vive en el paquete de base de datos para no
 * duplicar dependencias en la capa web.
 */
export async function checkConnection(probe: DatabaseProbe): Promise<ConnectionCheck> {
  try {
    await probe.connect();
    const serverVersion = await probe.version();
    return {
      ok: true,
      provider: 'ok',
      serverVersion,
      message: 'Conexión establecida correctamente',
    };
  } catch (error) {
    return {
      ok: false,
      provider: 'error',
      message: error instanceof Error ? error.message : 'Error desconocido al conectar',
    };
  } finally {
    await probe.disconnect().catch(() => undefined);
  }
}

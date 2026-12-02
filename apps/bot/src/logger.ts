type Level = 'debug' | 'info' | 'warn' | 'error';

const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const minimum: Level = (process.env.LOG_LEVEL as Level | undefined) ?? 'info';

function write(level: Level, message: string, context?: Record<string, unknown>): void {
  if (order[level] < order[minimum]) {
    return;
  }

  const entry = {
    level,
    time: new Date().toISOString(),
    message,
    ...(context ?? {}),
  };
  const line = JSON.stringify(entry);

  if (level === 'error' || level === 'warn') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

export const logger = {
  debug: (message: string, context?: Record<string, unknown>) => write('debug', message, context),
  info: (message: string, context?: Record<string, unknown>) => write('info', message, context),
  warn: (message: string, context?: Record<string, unknown>) => write('warn', message, context),
  error: (message: string, context?: Record<string, unknown>) => write('error', message, context),
};

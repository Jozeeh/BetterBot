export type DatabaseProvider = 'sqlite' | 'postgresql' | 'mysql';

export interface TestConnectionInput {
  provider: DatabaseProvider;
  path?: string;
  host?: string;
  port?: string;
  name?: string;
  user?: string;
  password?: string;
  schema?: string;
  ssl?: boolean;
}

export interface TestConnectionResult {
  ok: boolean;
  message: string;
}

export interface Env {
  DATABASE_URL: string;
  PORT: number;
}

const DEFAULT_PORT = 3000;
const MIN_PORT = 1;
const MAX_PORT = 65535;

function readDatabaseUrl(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error('DATABASE_URL must be a non-empty string');
  }
  return value;
}

function readPort(value: unknown): number {
  if (value === undefined || value === '') {
    return DEFAULT_PORT;
  }
  const port = Number(value);
  if (!Number.isInteger(port) || port < MIN_PORT || port > MAX_PORT) {
    throw new Error(`PORT must be an integer from ${MIN_PORT} to ${MAX_PORT}`);
  }
  return port;
}

export function validateEnv(config: Record<string, unknown>): Env {
  return {
    DATABASE_URL: readDatabaseUrl(config.DATABASE_URL),
    PORT: readPort(config.PORT),
  };
}

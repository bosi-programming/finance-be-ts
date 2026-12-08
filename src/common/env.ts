export type SmtpSecurity = 'tls' | 'starttls' | 'none';

export interface SmtpEnv {
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_SECURITY: SmtpSecurity;
  SMTP_USERNAME?: string;
  SMTP_PASSWORD?: string;
  SMTP_FROM: string;
}

export interface Env extends SmtpEnv {
  DATABASE_URL: string;
  PORT: number;
  PUBLIC_URL: string;
  CORS_ORIGIN: string;
  SENTRY_DSN?: string;
  SENTRY_ENVIRONMENT?: string;
}

const DEFAULT_PORT = 3000;
const MIN_PORT = 1;
const MAX_PORT = 65535;
const TRAILING_SLASHES = /\/+$/;
const DEFAULT_SMTP_SECURITY: SmtpSecurity = 'tls';
const SMTP_SECURITY_VALUES: readonly SmtpSecurity[] = [
  'tls',
  'starttls',
  'none',
];

function isUnset(value: unknown): boolean {
  return value === undefined || value === '';
}

function readRequiredString(key: string, value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${key} must be a non-empty string`);
  }
  return value;
}

function readUrl(key: string, value: unknown): string {
  return readRequiredString(key, value).replace(TRAILING_SLASHES, '');
}

function parsePort(key: string, value: unknown): number {
  const port = Number(value);
  if (!Number.isInteger(port) || port < MIN_PORT || port > MAX_PORT) {
    throw new Error(
      `${key} must be an integer from ${MIN_PORT} to ${MAX_PORT}`,
    );
  }
  return port;
}

function readPort(value: unknown): number {
  if (isUnset(value)) {
    return DEFAULT_PORT;
  }
  return parsePort('PORT', value);
}

function readRequiredPort(key: string, value: unknown): number {
  if (isUnset(value)) {
    throw new Error(`${key} is required`);
  }
  return parsePort(key, value);
}

function readOptionalString(key: string, value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error(`${key} must be a string`);
  }
  return value;
}

function readOptionalNonBlank(key: string, value: unknown): string | undefined {
  const text = readOptionalString(key, value);
  return text === undefined || text.trim() === '' ? undefined : text;
}

function isSmtpSecurity(value: unknown): value is SmtpSecurity {
  return SMTP_SECURITY_VALUES.some((security) => security === value);
}

function readSmtpSecurity(value: unknown): SmtpSecurity {
  if (isUnset(value)) {
    return DEFAULT_SMTP_SECURITY;
  }
  if (!isSmtpSecurity(value)) {
    throw new Error(
      `SMTP_SECURITY must be one of ${SMTP_SECURITY_VALUES.join(', ')}`,
    );
  }
  return value;
}

function readSmtpLogin(
  config: Record<string, unknown>,
): Pick<SmtpEnv, 'SMTP_USERNAME' | 'SMTP_PASSWORD'> {
  const username = readOptionalNonBlank('SMTP_USERNAME', config.SMTP_USERNAME);
  const password = readOptionalNonBlank('SMTP_PASSWORD', config.SMTP_PASSWORD);
  if ((username === undefined) !== (password === undefined)) {
    throw new Error('SMTP_USERNAME and SMTP_PASSWORD must be set together');
  }
  return { SMTP_USERNAME: username, SMTP_PASSWORD: password };
}

function readSmtpEnv(config: Record<string, unknown>): SmtpEnv {
  return {
    SMTP_HOST: readRequiredString('SMTP_HOST', config.SMTP_HOST),
    SMTP_PORT: readRequiredPort('SMTP_PORT', config.SMTP_PORT),
    SMTP_SECURITY: readSmtpSecurity(config.SMTP_SECURITY),
    ...readSmtpLogin(config),
    SMTP_FROM: readRequiredString('SMTP_FROM', config.SMTP_FROM),
  };
}

export function validateEnv(config: Record<string, unknown>): Env {
  return {
    DATABASE_URL: readRequiredString('DATABASE_URL', config.DATABASE_URL),
    PORT: readPort(config.PORT),
    PUBLIC_URL: readUrl('PUBLIC_URL', config.PUBLIC_URL),
    CORS_ORIGIN: readUrl('CORS_ORIGIN', config.CORS_ORIGIN),
    SENTRY_DSN: readOptionalString('SENTRY_DSN', config.SENTRY_DSN),
    SENTRY_ENVIRONMENT: readOptionalString(
      'SENTRY_ENVIRONMENT',
      config.SENTRY_ENVIRONMENT,
    ),
    ...readSmtpEnv(config),
  };
}

import * as Sentry from '@sentry/nestjs';

function readNonBlank(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function initSentry(env: Record<string, string | undefined>): boolean {
  const dsn = readNonBlank(env.SENTRY_DSN);
  if (dsn === undefined) {
    return false;
  }
  Sentry.init({ dsn, environment: readNonBlank(env.SENTRY_ENVIRONMENT) });
  return true;
}

initSentry(process.env);

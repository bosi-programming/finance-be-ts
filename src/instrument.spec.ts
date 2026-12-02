import * as Sentry from '@sentry/nestjs';
import { initSentry } from './instrument';

jest.mock('@sentry/nestjs', () => ({ init: jest.fn() }));

const dsn = 'https://k@o1.ingest.sentry.io/1';

describe('initSentry', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('skips init when SENTRY_DSN is unset', () => {
    expect(initSentry({})).toBe(false);
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('skips init when SENTRY_DSN is empty', () => {
    expect(initSentry({ SENTRY_DSN: '' })).toBe(false);
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('skips init when SENTRY_DSN is whitespace', () => {
    expect(initSentry({ SENTRY_DSN: '   ' })).toBe(false);
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('calls init once with dsn and environment', () => {
    const result = initSentry({
      SENTRY_DSN: dsn,
      SENTRY_ENVIRONMENT: 'production',
    });

    expect(result).toBe(true);
    expect(Sentry.init).toHaveBeenCalledTimes(1);
    expect(Sentry.init).toHaveBeenCalledWith({
      dsn,
      environment: 'production',
    });
  });

  it('leaves environment undefined when SENTRY_ENVIRONMENT is unset', () => {
    initSentry({ SENTRY_DSN: dsn });

    expect(Sentry.init).toHaveBeenCalledWith({ dsn, environment: undefined });
  });

  it('leaves environment undefined when SENTRY_ENVIRONMENT is blank', () => {
    initSentry({ SENTRY_DSN: dsn, SENTRY_ENVIRONMENT: '   ' });

    expect(Sentry.init).toHaveBeenCalledWith({ dsn, environment: undefined });
  });

  it('trims spaces around dsn and environment', () => {
    initSentry({ SENTRY_DSN: ` ${dsn} `, SENTRY_ENVIRONMENT: ' production ' });

    expect(Sentry.init).toHaveBeenCalledWith({
      dsn,
      environment: 'production',
    });
  });
});

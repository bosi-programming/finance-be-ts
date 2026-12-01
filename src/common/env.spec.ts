import { validateEnv } from './env';

const url = 'postgresql://postgres:postgres@localhost:5432/finance';

describe('validateEnv', () => {
  it('throws when DATABASE_URL is missing', () => {
    expect(() => validateEnv({})).toThrow('DATABASE_URL');
  });

  it('throws when DATABASE_URL is empty', () => {
    expect(() => validateEnv({ DATABASE_URL: '' })).toThrow('DATABASE_URL');
  });

  it('throws when DATABASE_URL is only whitespace', () => {
    expect(() => validateEnv({ DATABASE_URL: '   ' })).toThrow('DATABASE_URL');
  });

  it('returns DATABASE_URL when set', () => {
    expect(validateEnv({ DATABASE_URL: url }).DATABASE_URL).toBe(url);
  });

  it('PORT defaults to 3000', () => {
    expect(validateEnv({ DATABASE_URL: url }).PORT).toBe(3000);
  });

  it("PORT '' defaults to 3000", () => {
    expect(validateEnv({ DATABASE_URL: url, PORT: '' }).PORT).toBe(3000);
  });

  it('PORT is parsed from a string', () => {
    expect(validateEnv({ DATABASE_URL: url, PORT: '8080' }).PORT).toBe(8080);
  });

  it('throws on a non-integer PORT', () => {
    expect(() => validateEnv({ DATABASE_URL: url, PORT: 'abc' })).toThrow(
      'PORT',
    );
  });

  it('throws on an out-of-range PORT', () => {
    expect(() => validateEnv({ DATABASE_URL: url, PORT: '70000' })).toThrow(
      'PORT',
    );
    expect(() => validateEnv({ DATABASE_URL: url, PORT: '0' })).toThrow('PORT');
  });

  it('accepts PORT at the bounds 1 and 65535', () => {
    expect(validateEnv({ DATABASE_URL: url, PORT: '1' }).PORT).toBe(1);
    expect(validateEnv({ DATABASE_URL: url, PORT: '65535' }).PORT).toBe(65535);
  });

  it('throws on PORT 65536', () => {
    expect(() => validateEnv({ DATABASE_URL: url, PORT: '65536' })).toThrow(
      'PORT',
    );
  });

  it('SENTRY_DSN is undefined when unset', () => {
    expect(validateEnv({ DATABASE_URL: url }).SENTRY_DSN).toBeUndefined();
  });

  it('SENTRY_DSN is returned when set', () => {
    const dsn = 'https://k@o1.ingest.sentry.io/1';

    expect(validateEnv({ DATABASE_URL: url, SENTRY_DSN: dsn }).SENTRY_DSN).toBe(
      dsn,
    );
  });

  it('SENTRY_ENVIRONMENT is returned when set', () => {
    expect(
      validateEnv({ DATABASE_URL: url, SENTRY_ENVIRONMENT: 'production' })
        .SENTRY_ENVIRONMENT,
    ).toBe('production');
  });

  it('SENTRY_ENVIRONMENT is undefined when unset', () => {
    expect(
      validateEnv({ DATABASE_URL: url }).SENTRY_ENVIRONMENT,
    ).toBeUndefined();
  });

  it('throws on a non-string SENTRY_DSN', () => {
    expect(() => validateEnv({ DATABASE_URL: url, SENTRY_DSN: 123 })).toThrow(
      'SENTRY_DSN',
    );
  });

  it('throws on a non-string SENTRY_ENVIRONMENT', () => {
    expect(() =>
      validateEnv({ DATABASE_URL: url, SENTRY_ENVIRONMENT: 1 }),
    ).toThrow('SENTRY_ENVIRONMENT');
  });
});

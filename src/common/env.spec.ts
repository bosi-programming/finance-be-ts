import { validateEnv } from './env';

const url = 'postgresql://postgres:postgres@localhost:5432/finance';

const base = {
  DATABASE_URL: url,
  SMTP_HOST: 'smtp.example.com',
  SMTP_PORT: '465',
  SMTP_FROM: 'Finance <finance@example.com>',
  PUBLIC_URL: 'https://finance.example.com',
  CORS_ORIGIN: 'https://finance.example.com',
};

function without(key: keyof typeof base): Record<string, unknown> {
  const config: Record<string, unknown> = { ...base };
  delete config[key];
  return config;
}

describe('validateEnv', () => {
  it('throws when DATABASE_URL is missing', () => {
    expect(() => validateEnv(without('DATABASE_URL'))).toThrow('DATABASE_URL');
  });

  it('throws when DATABASE_URL is empty', () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: '' })).toThrow(
      'DATABASE_URL',
    );
  });

  it('throws when DATABASE_URL is only whitespace', () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: '   ' })).toThrow(
      'DATABASE_URL',
    );
  });

  it('returns DATABASE_URL when set', () => {
    expect(validateEnv(base).DATABASE_URL).toBe(url);
  });

  it('PORT defaults to 3000', () => {
    expect(validateEnv(base).PORT).toBe(3000);
  });

  it("PORT '' defaults to 3000", () => {
    expect(validateEnv({ ...base, PORT: '' }).PORT).toBe(3000);
  });

  it('PORT is parsed from a string', () => {
    expect(validateEnv({ ...base, PORT: '8080' }).PORT).toBe(8080);
  });

  it('throws on a non-integer PORT', () => {
    expect(() => validateEnv({ ...base, PORT: 'abc' })).toThrow('PORT');
  });

  it('throws on an out-of-range PORT', () => {
    expect(() => validateEnv({ ...base, PORT: '70000' })).toThrow('PORT');
    expect(() => validateEnv({ ...base, PORT: '0' })).toThrow('PORT');
  });

  it('accepts PORT at the bounds 1 and 65535', () => {
    expect(validateEnv({ ...base, PORT: '1' }).PORT).toBe(1);
    expect(validateEnv({ ...base, PORT: '65535' }).PORT).toBe(65535);
  });

  it('throws on PORT 65536', () => {
    expect(() => validateEnv({ ...base, PORT: '65536' })).toThrow('PORT');
  });

  it('SENTRY_DSN is undefined when unset', () => {
    expect(validateEnv(base).SENTRY_DSN).toBeUndefined();
  });

  it('SENTRY_DSN is returned when set', () => {
    const dsn = 'https://k@o1.ingest.sentry.io/1';

    expect(validateEnv({ ...base, SENTRY_DSN: dsn }).SENTRY_DSN).toBe(dsn);
  });

  it('SENTRY_ENVIRONMENT is returned when set', () => {
    expect(
      validateEnv({ ...base, SENTRY_ENVIRONMENT: 'production' })
        .SENTRY_ENVIRONMENT,
    ).toBe('production');
  });

  it('SENTRY_ENVIRONMENT is undefined when unset', () => {
    expect(validateEnv(base).SENTRY_ENVIRONMENT).toBeUndefined();
  });

  it('throws on a non-string SENTRY_DSN', () => {
    expect(() => validateEnv({ ...base, SENTRY_DSN: 123 })).toThrow(
      'SENTRY_DSN',
    );
  });

  it('throws on a non-string SENTRY_ENVIRONMENT', () => {
    expect(() => validateEnv({ ...base, SENTRY_ENVIRONMENT: 1 })).toThrow(
      'SENTRY_ENVIRONMENT',
    );
  });

  it('throws when SMTP_HOST is missing', () => {
    expect(() => validateEnv(without('SMTP_HOST'))).toThrow('SMTP_HOST');
  });

  it('throws when SMTP_HOST is blank', () => {
    expect(() => validateEnv({ ...base, SMTP_HOST: '  ' })).toThrow(
      'SMTP_HOST',
    );
  });

  it('returns SMTP_HOST when set', () => {
    expect(validateEnv(base).SMTP_HOST).toBe('smtp.example.com');
  });

  it('throws when SMTP_PORT is missing', () => {
    expect(() => validateEnv(without('SMTP_PORT'))).toThrow('SMTP_PORT');
  });

  it("throws when SMTP_PORT is ''", () => {
    expect(() => validateEnv({ ...base, SMTP_PORT: '' })).toThrow('SMTP_PORT');
  });

  it('throws on a non-integer SMTP_PORT', () => {
    expect(() => validateEnv({ ...base, SMTP_PORT: '25.5' })).toThrow(
      'SMTP_PORT',
    );
  });

  it('throws on SMTP_PORT 0', () => {
    expect(() => validateEnv({ ...base, SMTP_PORT: '0' })).toThrow('SMTP_PORT');
  });

  it('throws on SMTP_PORT 65536', () => {
    expect(() => validateEnv({ ...base, SMTP_PORT: '65536' })).toThrow(
      'SMTP_PORT',
    );
  });

  it('throws on a whitespace-only PORT', () => {
    expect(() => validateEnv({ ...base, PORT: ' ' })).toThrow('PORT');
  });

  it('SMTP_PORT is parsed from a string', () => {
    expect(validateEnv(base).SMTP_PORT).toBe(465);
  });

  it('accepts SMTP_PORT at the bounds 1 and 65535', () => {
    expect(validateEnv({ ...base, SMTP_PORT: '1' }).SMTP_PORT).toBe(1);
    expect(validateEnv({ ...base, SMTP_PORT: '65535' }).SMTP_PORT).toBe(65535);
  });

  it('throws when SMTP_FROM is missing', () => {
    expect(() => validateEnv(without('SMTP_FROM'))).toThrow('SMTP_FROM');
  });

  it('throws when SMTP_FROM is blank', () => {
    expect(() => validateEnv({ ...base, SMTP_FROM: '' })).toThrow('SMTP_FROM');
  });

  it('returns SMTP_FROM as given, display name included', () => {
    expect(validateEnv(base).SMTP_FROM).toBe('Finance <finance@example.com>');
  });

  it('SMTP_SECURITY defaults to tls when unset', () => {
    expect(validateEnv(base).SMTP_SECURITY).toBe('tls');
  });

  it("SMTP_SECURITY '' defaults to tls", () => {
    expect(validateEnv({ ...base, SMTP_SECURITY: '' }).SMTP_SECURITY).toBe(
      'tls',
    );
  });

  it.each(['tls', 'starttls', 'none'])('SMTP_SECURITY accepts %s', (value) => {
    expect(validateEnv({ ...base, SMTP_SECURITY: value }).SMTP_SECURITY).toBe(
      value,
    );
  });

  it('throws on an unknown SMTP_SECURITY', () => {
    expect(() => validateEnv({ ...base, SMTP_SECURITY: 'ssl' })).toThrow(
      'SMTP_SECURITY',
    );
  });

  it('throws on SMTP_SECURITY TLS in upper case', () => {
    expect(() => validateEnv({ ...base, SMTP_SECURITY: 'TLS' })).toThrow(
      'SMTP_SECURITY',
    );
  });

  it('throws on a whitespace-only SMTP_SECURITY', () => {
    expect(() => validateEnv({ ...base, SMTP_SECURITY: ' ' })).toThrow(
      'SMTP_SECURITY',
    );
  });

  it('throws on a non-string SMTP_USERNAME', () => {
    expect(() => validateEnv({ ...base, SMTP_USERNAME: 123 })).toThrow(
      'SMTP_USERNAME',
    );
  });

  it('throws on a non-string SMTP_PASSWORD', () => {
    expect(() => validateEnv({ ...base, SMTP_PASSWORD: 123 })).toThrow(
      'SMTP_PASSWORD',
    );
  });

  it('throws on SMTP_USERNAME without SMTP_PASSWORD', () => {
    expect(() => validateEnv({ ...base, SMTP_USERNAME: 'user' })).toThrow(
      'SMTP_USERNAME and SMTP_PASSWORD must be set together',
    );
  });

  it('throws on SMTP_PASSWORD without SMTP_USERNAME', () => {
    expect(() => validateEnv({ ...base, SMTP_PASSWORD: 'secret' })).toThrow(
      'SMTP_USERNAME and SMTP_PASSWORD must be set together',
    );
  });

  it('returns SMTP_USERNAME and SMTP_PASSWORD when both are set', () => {
    const env = validateEnv({
      ...base,
      SMTP_USERNAME: 'user',
      SMTP_PASSWORD: 'secret',
    });

    expect([env.SMTP_USERNAME, env.SMTP_PASSWORD]).toEqual(['user', 'secret']);
  });

  it('blank SMTP_USERNAME and SMTP_PASSWORD are both undefined', () => {
    const env = validateEnv({ ...base, SMTP_USERNAME: '', SMTP_PASSWORD: ' ' });

    expect([env.SMTP_USERNAME, env.SMTP_PASSWORD]).toEqual([
      undefined,
      undefined,
    ]);
  });

  it('SMTP_USERNAME and SMTP_PASSWORD are undefined when unset', () => {
    const env = validateEnv(base);

    expect([env.SMTP_USERNAME, env.SMTP_PASSWORD]).toEqual([
      undefined,
      undefined,
    ]);
  });

  it('throws naming PUBLIC_URL when it is missing', () => {
    expect(() => validateEnv(without('PUBLIC_URL'))).toThrow('PUBLIC_URL');
  });

  it.each(['', '   '])("throws naming PUBLIC_URL when it is '%s'", (value) => {
    expect(() => validateEnv({ ...base, PUBLIC_URL: value })).toThrow(
      'PUBLIC_URL',
    );
  });

  it('returns PUBLIC_URL when set', () => {
    expect(validateEnv(base).PUBLIC_URL).toBe('https://finance.example.com');
  });

  it('strips trailing slashes from PUBLIC_URL', () => {
    expect(
      validateEnv({ ...base, PUBLIC_URL: 'https://finance.example.com//' })
        .PUBLIC_URL,
    ).toBe('https://finance.example.com');
  });

  it('returns CORS_ORIGIN when set', () => {
    expect(validateEnv(base).CORS_ORIGIN).toBe('https://finance.example.com');
  });

  it('drops trailing slashes from CORS_ORIGIN', () => {
    expect(
      validateEnv({ ...base, CORS_ORIGIN: 'https://finance.example.com//' })
        .CORS_ORIGIN,
    ).toBe('https://finance.example.com');
  });

  it('throws when CORS_ORIGIN is missing', () => {
    expect(() => validateEnv(without('CORS_ORIGIN'))).toThrow('CORS_ORIGIN');
  });

  it('throws when CORS_ORIGIN is empty', () => {
    expect(() => validateEnv({ ...base, CORS_ORIGIN: '' })).toThrow(
      'CORS_ORIGIN',
    );
  });

  it('throws when CORS_ORIGIN is only whitespace', () => {
    expect(() => validateEnv({ ...base, CORS_ORIGIN: '   ' })).toThrow(
      'CORS_ORIGIN',
    );
  });
});

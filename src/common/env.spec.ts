import { validateEnv } from './env';

const url = 'postgresql://postgres:postgres@localhost:5432/finance';

describe('validateEnv', () => {
  it('throws when DATABASE_URL is missing', () => {
    expect(() => validateEnv({})).toThrow('DATABASE_URL');
  });

  it('throws when DATABASE_URL is empty', () => {
    expect(() => validateEnv({ DATABASE_URL: '' })).toThrow('DATABASE_URL');
  });

  it('returns DATABASE_URL when set', () => {
    expect(validateEnv({ DATABASE_URL: url }).DATABASE_URL).toBe(url);
  });

  it('PORT defaults to 3000', () => {
    expect(validateEnv({ DATABASE_URL: url }).PORT).toBe(3000);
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
});

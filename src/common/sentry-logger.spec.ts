import * as Sentry from '@sentry/nestjs';
import { SentryLogger } from './sentry-logger';

jest.mock('@sentry/nestjs', () => ({
  logger: {
    trace: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    fatal: jest.fn(),
  },
}));

describe('SentryLogger', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('log sends info with its context', () => {
    new SentryLogger().log('hello', 'Ctx');

    expect(Sentry.logger.info).toHaveBeenCalledTimes(1);
    expect(Sentry.logger.info).toHaveBeenCalledWith('hello', {
      context: 'Ctx',
    });
  });

  it.each([
    ['warn', 'warn'],
    ['debug', 'debug'],
    ['verbose', 'trace'],
    ['fatal', 'fatal'],
  ] as const)('%s maps to the Sentry %s level', (method, level) => {
    new SentryLogger()[method]('hello', 'Ctx');

    expect(Sentry.logger[level]).toHaveBeenCalledTimes(1);
    expect(Sentry.logger[level]).toHaveBeenCalledWith('hello', {
      context: 'Ctx',
    });
  });

  it('error sends stack and context', () => {
    new SentryLogger().error('boom', 'stack-text', 'Ctx');

    expect(Sentry.logger.error).toHaveBeenCalledTimes(1);
    expect(Sentry.logger.error).toHaveBeenCalledWith('boom', {
      context: 'Ctx',
      stack: 'stack-text',
    });
  });

  it('no context gives empty attributes', () => {
    new SentryLogger().log('hello');

    expect(Sentry.logger.info).toHaveBeenCalledWith('hello', {});
  });

  it('an Error message is sent as its text', () => {
    new SentryLogger().log(new Error('e'));

    expect(Sentry.logger.info).toHaveBeenCalledWith('e', {});
  });

  it('an object message is sent as JSON', () => {
    new SentryLogger().log({ a: 1 });

    expect(Sentry.logger.info).toHaveBeenCalledWith('{"a":1}', {});
  });

  it('error with one stack-shaped param sends it as stack', () => {
    const stack = 'Error: x\n    at fn (/app/file.ts:1:2)';

    new SentryLogger().error('x', stack);

    expect(Sentry.logger.error).toHaveBeenCalledWith('x', { stack });
  });

  it('error with one plain param sends it as context', () => {
    new SentryLogger().error('x', 'Ctx');

    expect(Sentry.logger.error).toHaveBeenCalledWith('x', { context: 'Ctx' });
  });

  it('an Error sent to error carries its stack', () => {
    const err = new Error('boom');

    new SentryLogger().error(err, undefined, 'Ctx');

    expect(Sentry.logger.error).toHaveBeenCalledWith('boom', {
      context: 'Ctx',
      stack: err.stack,
    });
  });

  it('a circular object message does not throw', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;

    expect(() => new SentryLogger().log(circular)).not.toThrow();
    expect(Sentry.logger.info).toHaveBeenCalledWith('[object Object]', {});
  });

  it('an undefined message is sent as text', () => {
    new SentryLogger().log(undefined);

    expect(Sentry.logger.info).toHaveBeenCalledWith('undefined', {});
  });

  it('falls back to the logger context when no context is given', () => {
    new SentryLogger('Ctx').log('hello');

    expect(Sentry.logger.info).toHaveBeenCalledWith('hello', {
      context: 'Ctx',
    });
  });
});

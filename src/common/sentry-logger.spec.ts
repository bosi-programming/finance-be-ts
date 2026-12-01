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
});

import {
  BadRequestException,
  Controller,
  Get,
  INestApplication,
  Param,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { DomainError, type DomainErrorKind } from './domain-error';
import { ErrorReportingModule } from './error-reporting.module';

type SentryCore = { captureException: (...args: unknown[]) => string };

const sentryCore = jest.requireActual<SentryCore>(
  require.resolve('@sentry/core', {
    paths: [require.resolve('@sentry/nestjs')],
  }),
);

type LoggerSpies = Record<
  'log' | 'error' | 'warn' | 'debug' | 'verbose' | 'fatal',
  jest.Mock<void, unknown[]>
>;

function spyLogger(): LoggerSpies {
  return {
    log: jest.fn<void, unknown[]>(),
    error: jest.fn<void, unknown[]>(),
    warn: jest.fn<void, unknown[]>(),
    debug: jest.fn<void, unknown[]>(),
    verbose: jest.fn<void, unknown[]>(),
    fatal: jest.fn<void, unknown[]>(),
  };
}

@Controller('spec')
class ThrowingController {
  @Get('error')
  plainError(): never {
    throw new Error('boom');
  }

  @Get('bad-request')
  badRequest(): never {
    throw new BadRequestException('bad input');
  }

  @Get('unavailable')
  unavailable(): never {
    throw new ServiceUnavailableException('down');
  }

  @Get('domain/:kind')
  domain(@Param('kind') kind: DomainErrorKind): never {
    throw new DomainError(kind, `domain ${kind}`);
  }

  @Get('string')
  nonError(): never {
    const thrown: unknown = 'oops';
    throw thrown;
  }
}

describe('AllExceptionsFilter', () => {
  let app: INestApplication<Server>;
  let logger: LoggerSpies;
  let captureSpy: jest.SpyInstance<string, unknown[]>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ErrorReportingModule],
      controllers: [ThrowingController],
    }).compile();
    logger = spyLogger();
    app = moduleRef.createNestApplication<INestApplication<Server>>({ logger });
    await app.init();
    jest.clearAllMocks();
    captureSpy = jest
      .spyOn(sentryCore, 'captureException')
      .mockImplementation(() => 'event-id');
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it("plain Error answers 500 with Nest's default body", async () => {
    const res = await request(app.getHttpServer()).get('/spec/error');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      statusCode: 500,
      message: 'Internal server error',
    });
  });

  it('plain Error is logged once as error', async () => {
    await request(app.getHttpServer()).get('/spec/error');

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error.mock.calls[0][0]).toEqual(new Error('boom'));
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('plain Error is sent to Sentry once', async () => {
    await request(app.getHttpServer()).get('/spec/error');

    expect(captureSpy).toHaveBeenCalledTimes(1);
    expect(captureSpy.mock.calls[0][0]).toEqual(new Error('boom'));
  });

  it('4xx HttpException keeps its status and body', async () => {
    const res = await request(app.getHttpServer()).get('/spec/bad-request');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      statusCode: 400,
      message: 'bad input',
      error: 'Bad Request',
    });
  });

  it('4xx HttpException is logged once as warn', async () => {
    await request(app.getHttpServer()).get('/spec/bad-request');

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      'bad input',
      'AllExceptionsFilter',
    );
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('4xx HttpException is not sent to Sentry', async () => {
    await request(app.getHttpServer()).get('/spec/bad-request');

    expect(captureSpy).not.toHaveBeenCalled();
  });

  it('5xx HttpException keeps its status and body and logs as error', async () => {
    const res = await request(app.getHttpServer()).get('/spec/unavailable');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      statusCode: 503,
      message: 'down',
      error: 'Service Unavailable',
    });
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      'down',
      expect.stringContaining('ServiceUnavailableException: down'),
      'AllExceptionsFilter',
    );
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('non-Error throw is sent to Sentry once', async () => {
    await request(app.getHttpServer()).get('/spec/string');

    expect(captureSpy).toHaveBeenCalledTimes(1);
    expect(captureSpy.mock.calls[0][0]).toBe('oops');
  });

  it('non-Error throw answers 500 and logs its string', async () => {
    const res = await request(app.getHttpServer()).get('/spec/string');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      statusCode: 500,
      message: 'Internal server error',
    });
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error.mock.calls[0][0]).toBe('oops');
  });

  it.each([
    ['bad-request', 400, 'Bad Request'],
    ['unauthorized', 401, 'Unauthorized'],
    ['forbidden', 403, 'Forbidden'],
    ['conflict', 409, 'Conflict'],
    ['not-found', 404, 'Not Found'],
  ])(
    'DomainError of kind %s answers %i with { statusCode, message, error }',
    async (kind, status, error) => {
      const res = await request(app.getHttpServer()).get(
        `/spec/domain/${kind}`,
      );

      expect(res.status).toBe(status);
      expect(res.body).toEqual({
        statusCode: status,
        message: `domain ${kind}`,
        error,
      });
    },
  );

  it('DomainError is logged once as warn', async () => {
    await request(app.getHttpServer()).get('/spec/domain/conflict');

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      'domain conflict',
      'AllExceptionsFilter',
    );
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('DomainError is not sent to Sentry', async () => {
    await request(app.getHttpServer()).get('/spec/domain/conflict');

    expect(captureSpy).not.toHaveBeenCalled();
  });
});

import {
  BadRequestException,
  Controller,
  Get,
  INestApplication,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ErrorReportingModule } from './error-reporting.module';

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

  @Get('string')
  nonError(): never {
    const thrown: unknown = 'oops';
    throw thrown;
  }
}

describe('AllExceptionsFilter', () => {
  let app: INestApplication;
  let errorSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ErrorReportingModule],
      controllers: [ThrowingController],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    errorSpy = jest.spyOn(Logger, 'error').mockImplementation(() => undefined);
    warnSpy = jest.spyOn(Logger, 'warn').mockImplementation(() => undefined);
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

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith(
      'boom',
      expect.stringContaining('Error: boom'),
      'AllExceptionsFilter',
    );
    expect(warnSpy).not.toHaveBeenCalled();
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

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith('bad input', 'AllExceptionsFilter');
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('5xx HttpException keeps its status and body and logs as error', async () => {
    const res = await request(app.getHttpServer()).get('/spec/unavailable');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      statusCode: 503,
      message: 'down',
      error: 'Service Unavailable',
    });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('non-Error throw answers 500 and logs its string', async () => {
    const res = await request(app.getHttpServer()).get('/spec/string');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      statusCode: 500,
      message: 'Internal server error',
    });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy.mock.calls[0][0]).toBe('oops');
  });
});

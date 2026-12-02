import { createServer } from 'node:net';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { restoreDatabaseUrl } from './support/env';
import { startTestDatabase, TestDatabase } from './support/postgres';

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

describe('bootstrap', () => {
  const originalUrl = process.env.DATABASE_URL;
  const originalPort = process.env.PORT;
  let database: TestDatabase;
  let app: INestApplication;
  let port: number;
  let configureApp: jest.SpyInstance;
  let enableShutdownHooks: jest.SpyInstance;
  let disconnect: jest.SpyInstance;
  let sentryLog: jest.SpyInstance;
  let filterCatch: jest.SpyInstance;

  beforeAll(async () => {
    database = await startTestDatabase();
    port = await freePort();
    process.env.DATABASE_URL = database.url;
    process.env.PORT = String(port);
    await jest.isolateModulesAsync(async () => {
      const configureAppModule = await import('../src/common/configure-app');
      const { NestApplication } = await import('@nestjs/core');
      const { PrismaService } = await import('../src/database/prisma.service');
      const { SentryLogger } = await import('../src/common/sentry-logger');
      const { AllExceptionsFilter } =
        await import('../src/common/all-exceptions.filter');
      sentryLog = jest.spyOn(SentryLogger.prototype, 'log');
      filterCatch = jest.spyOn(AllExceptionsFilter.prototype, 'catch');
      configureApp = jest.spyOn(configureAppModule, 'configureApp');
      enableShutdownHooks = jest.spyOn(
        NestApplication.prototype,
        'enableShutdownHooks',
      );
      const { bootstrap } = await import('../src/main');
      app = await bootstrap();
      disconnect = jest.spyOn(app.get(PrismaService), '$disconnect');
    });
  });

  afterAll(async () => {
    await database?.stop();
    restoreDatabaseUrl(originalUrl);
    if (originalPort === undefined) {
      delete process.env.PORT;
    } else {
      process.env.PORT = originalPort;
    }
  });

  it('applies configureApp and enables shutdown hooks', () => {
    expect(configureApp).toHaveBeenCalledWith(app);
    expect(enableShutdownHooks).toHaveBeenCalledTimes(1);
  });

  it('listens on the configured PORT', async () => {
    const response = await request(`http://127.0.0.1:${port}`).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('routes Nest Logger calls through SentryLogger', () => {
    expect(sentryLog).toHaveBeenCalled();
  });

  it('answers an unknown route through AllExceptionsFilter', async () => {
    const response = await request(`http://127.0.0.1:${port}`).get('/nope');

    expect(response.status).toBe(404);
    expect(filterCatch).toHaveBeenCalledTimes(1);
  });

  it('closing the app disconnects Prisma', async () => {
    await app.close();

    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});

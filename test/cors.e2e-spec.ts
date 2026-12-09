import { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { restoreDatabaseUrl } from './support/env';
import { startTestDatabase, TestDatabase } from './support/postgres';

const configuredOrigin = 'https://finance.example.com/';
const allowedOrigin = 'https://finance.example.com';
const otherOrigin = 'https://other.example.com';

function restoreCorsOrigin(value: string | undefined): void {
  if (value === undefined) {
    delete process.env.CORS_ORIGIN;
    return;
  }
  process.env.CORS_ORIGIN = value;
}

describe('CORS', () => {
  const originalUrl = process.env.DATABASE_URL;
  const originalCorsOrigin = process.env.CORS_ORIGIN;
  let database: TestDatabase;
  let app: INestApplication<Server>;

  function preflight(path: string, origin: string): request.Test {
    return request(app.getHttpServer())
      .options(path)
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');
  }

  function health(origin: string): request.Test {
    return request(app.getHttpServer()).get('/health').set('Origin', origin);
  }

  beforeAll(async () => {
    database = await startTestDatabase();
    process.env.DATABASE_URL = database.url;
    process.env.CORS_ORIGIN = configuredOrigin;
    await jest.isolateModulesAsync(async () => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module');
      const { configureApp } = await import('../src/common/configure-app');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = configureApp(
        moduleRef.createNestApplication<INestApplication<Server>>({
          logger: false,
        }),
      );
      await app.init();
    });
  });

  afterAll(async () => {
    await app?.close();
    await database?.stop();
    restoreDatabaseUrl(originalUrl);
    restoreCorsOrigin(originalCorsOrigin);
  });

  it('a preflight from CORS_ORIGIN to /auth/login gets the CORS headers', async () => {
    const response = await preflight('/auth/login', allowedOrigin);

    expect({
      status: response.status,
      origin: response.headers['access-control-allow-origin'],
      methods: response.headers['access-control-allow-methods'],
      headers: response.headers['access-control-allow-headers'],
    }).toEqual({
      status: 204,
      origin: allowedOrigin,
      methods: 'GET,POST,PUT',
      headers: 'authorization,content-type',
    });
  });

  it('a preflight from CORS_ORIGIN gets no allow-credentials', async () => {
    const response = await preflight('/auth/login', allowedOrigin);

    expect(response.headers['access-control-allow-origin']).toBe(allowedOrigin);
    expect(
      response.headers['access-control-allow-credentials'],
    ).toBeUndefined();
  });

  it('a preflight from CORS_ORIGIN to /mcp gets the same CORS headers', async () => {
    const response = await preflight('/mcp', allowedOrigin);

    expect({
      status: response.status,
      origin: response.headers['access-control-allow-origin'],
      methods: response.headers['access-control-allow-methods'],
      headers: response.headers['access-control-allow-headers'],
      credentials: response.headers['access-control-allow-credentials'],
    }).toEqual({
      status: 204,
      origin: allowedOrigin,
      methods: 'GET,POST,PUT',
      headers: 'authorization,content-type',
      credentials: undefined,
    });
  });

  it('GET /health from CORS_ORIGIN gets allow-origin', async () => {
    const response = await health(allowedOrigin);

    expect({
      status: response.status,
      origin: response.headers['access-control-allow-origin'],
    }).toEqual({ status: 200, origin: allowedOrigin });
  });

  it('a preflight from another origin gets no allow-origin', async () => {
    const response = await preflight('/auth/login', otherOrigin);

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('GET /health from another origin gets no allow-origin', async () => {
    const response = await health(otherOrigin);

    expect({
      status: response.status,
      origin: response.headers['access-control-allow-origin'],
    }).toEqual({ status: 200, origin: undefined });
  });
});

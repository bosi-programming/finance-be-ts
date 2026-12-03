import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../src/common/configure-app';
import { restoreDatabaseUrl } from './support/env';
import { startTestDatabase, TestDatabase } from './support/postgres';

describe('GET /health', () => {
  const originalUrl = process.env.DATABASE_URL;
  let database: TestDatabase;
  let app: INestApplication;

  beforeAll(async () => {
    database = await startTestDatabase();
    process.env.DATABASE_URL = database.url;
    await jest.isolateModulesAsync(async () => {
      const { AppModule } = await import('../src/app.module');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = configureApp(moduleRef.createNestApplication());
      await app.init();
    });
  });

  afterAll(async () => {
    await app?.close();
    await database?.stop();
    restoreDatabaseUrl(originalUrl);
  });

  it('GET /health answers 200 with status ok', async () => {
    const response = await request(app.getHttpServer()).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('GET /health/sentry-test-error answers 500', async () => {
    const response = await request(app.getHttpServer()).get(
      '/health/sentry-test-error',
    );

    expect(response.status).toBe(500);
  });
});

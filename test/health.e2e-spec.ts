import { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { restoreDatabaseUrl } from './support/env';
import { startTestDatabase, TestDatabase } from './support/postgres';

describe('GET /health', () => {
  const originalUrl = process.env.DATABASE_URL;
  let database: TestDatabase;
  let app: INestApplication<Server>;

  beforeAll(async () => {
    database = await startTestDatabase();
    process.env.DATABASE_URL = database.url;
    await jest.isolateModulesAsync(async () => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module');
      const { configureApp } = await import('../src/common/configure-app');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = configureApp(
        moduleRef.createNestApplication<INestApplication<Server>>(),
      );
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
});

import { INestApplication } from '@nestjs/common';
import { restoreDatabaseUrl } from './support/env';

describe('AppModule boot', () => {
  const originalUrl = process.env.DATABASE_URL;
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close().catch(() => undefined);
    app = undefined;
    restoreDatabaseUrl(originalUrl);
  });

  it('boot fails when DATABASE_URL is empty', async () => {
    process.env.DATABASE_URL = '';

    const boot = jest.isolateModulesAsync(async () => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module');
      await Test.createTestingModule({ imports: [AppModule] }).compile();
    });

    await expect(boot).rejects.toThrow('DATABASE_URL');
  });

  it('boot fails when Postgres is unreachable', async () => {
    process.env.DATABASE_URL =
      'postgresql://postgres:postgres@127.0.0.1:1/finance';

    const boot = jest.isolateModulesAsync(async () => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module');
      const { configureApp } = await import('../src/common/configure-app');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = configureApp(moduleRef.createNestApplication());
      await app.init();
    });

    await expect(boot).rejects.toThrow();
  });
});

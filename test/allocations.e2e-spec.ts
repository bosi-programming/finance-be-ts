import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import type { PrismaService } from '../src/database/prisma.service';
import { restoreDatabaseUrl } from './support/env';
import { startTestDatabase, TestDatabase } from './support/postgres';

interface Budget {
  id: string;
  name: string;
  type: string;
  value: number;
  category: string;
}

interface AllocationFixture {
  input: { version: string; salary: number; budgets: Budget[] };
  expected: unknown;
}

const FIXTURES_DIR = join(__dirname, 'fixtures', 'allocation');

const fixtureFiles = readdirSync(FIXTURES_DIR)
  .filter((file) => file.endsWith('.json'))
  .sort();

function readFixture(file: string): AllocationFixture {
  return JSON.parse(
    readFileSync(join(FIXTURES_DIR, file), 'utf8'),
  ) as AllocationFixture;
}

const rent: Budget = {
  id: '1',
  name: 'Rent',
  type: 'fixed',
  value: 2000,
  category: 'Housing',
};

const validBody = { salary: 5000, budgets: [rent] };

function withBudget(changes: Record<string, unknown>) {
  return { ...validBody, budgets: [{ ...rent, ...changes }] };
}

function nestedBudgets(depth: number): unknown {
  let budgets: unknown = [rent];
  for (let level = 0; level < depth; level += 1) {
    budgets = [budgets];
  }
  return budgets;
}

describe('allocation routes', () => {
  const originalUrl = process.env.DATABASE_URL;
  let database: TestDatabase;
  let app: INestApplication<Server>;
  let prisma: PrismaService;
  let token: string;

  function http() {
    return request(app.getHttpServer());
  }

  function postAllocation(body: unknown) {
    return http()
      .post('/allocations')
      .set('Authorization', `Bearer ${token}`)
      .send(body as object);
  }

  async function logInNewUser(): Promise<string> {
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@x.test`,
        passwordHash: 'hash',
        confirmedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    });
    const newToken = randomUUID();
    await prisma.session.create({
      data: {
        tokenHash: createHash('sha256').update(newToken).digest('hex'),
        userId: user.id,
        expiresAt: new Date('2099-01-01T00:00:00.000Z'),
      },
    });
    return newToken;
  }

  beforeAll(async () => {
    database = await startTestDatabase();
    process.env.DATABASE_URL = database.url;
    await jest.isolateModulesAsync(async () => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module');
      const { configureApp } = await import('../src/common/configure-app');
      const prismaModule = await import('../src/database/prisma.service');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = configureApp(
        moduleRef.createNestApplication<INestApplication<Server>>({
          logger: false,
        }),
      );
      await app.init();
      prisma = app.get(prismaModule.PrismaService);
    });
    token = await logInNewUser();
  });

  afterAll(async () => {
    await app?.close();
    await database?.stop();
    restoreDatabaseUrl(originalUrl);
  });

  it.each(fixtureFiles)(
    'answers 200 with the expected result for %s',
    async (file) => {
      const { input, expected } = readFixture(file);

      const res = await postAllocation({
        salary: input.salary,
        budgets: input.budgets,
      });

      expect([res.status, res.body]).toEqual([200, expected]);
    },
  );

  it('rejects a negative salary with 400', async () => {
    const res = await postAllocation({ ...validBody, salary: -1 });

    expect(res.status).toBe(400);
  });

  it('answers 401 without a token', async () => {
    const res = await http().post('/allocations').send(validBody);

    expect(res.status).toBe(401);
  });

  it('answers 401 with an unknown token', async () => {
    const res = await http()
      .post('/allocations')
      .set('Authorization', `Bearer ${randomUUID()}`)
      .send(validBody);

    expect(res.status).toBe(401);
  });

  it.each(['id', 'name', 'category'])(
    'rejects an empty %s with 400',
    async (field) => {
      const res = await postAllocation(withBudget({ [field]: '' }));

      expect(res.status).toBe(400);
    },
  );

  it.each(['id', 'name', 'category'])(
    'rejects a null character in %s with 400',
    async (field) => {
      const res = await postAllocation(withBudget({ [field]: 'a\u0000b' }));

      expect(res.status).toBe(400);
    },
  );

  it.each(['id', 'name', 'category'])(
    'rejects a non-string %s with 400',
    async (field) => {
      const res = await postAllocation(withBudget({ [field]: 7 }));

      expect(res.status).toBe(400);
    },
  );

  it('rejects an unknown budget type with 400', async () => {
    const res = await postAllocation(withBudget({ type: 'monthly' }));

    expect(res.status).toBe(400);
  });

  it('rejects a negative budget value with 400', async () => {
    const res = await postAllocation(withBudget({ value: -1 }));

    expect(res.status).toBe(400);
  });

  it('rejects a non-number budget value with 400', async () => {
    const res = await postAllocation(withBudget({ value: '10' }));

    expect(res.status).toBe(400);
  });

  it('rejects a non-number salary with 400', async () => {
    const res = await postAllocation({ ...validBody, salary: '5000' });

    expect(res.status).toBe(400);
  });

  it('rejects budgets that are not an array with 400', async () => {
    const res = await postAllocation({ ...validBody, budgets: {} });

    expect(res.status).toBe(400);
  });

  it('rejects a budget that is not an object with 400', async () => {
    const res = await postAllocation({ ...validBody, budgets: ['rent'] });

    expect(res.status).toBe(400);
  });

  it('rejects a single budget object with 400', async () => {
    const res = await postAllocation({ ...validBody, budgets: rent });

    expect(res.status).toBe(400);
  });

  it('accepts a zero budget value', async () => {
    const res = await postAllocation(withBudget({ value: 0 }));

    expect(res.status).toBe(200);
  });

  it('accepts empty budgets and a zero salary', async () => {
    const res = await postAllocation({ salary: 0, budgets: [] });

    expect(res.status).toBe(200);
  });

  it('rejects a version field with 400', async () => {
    const res = await postAllocation({ ...validBody, version: 'v0' });

    expect(res.status).toBe(400);
  });

  it('rejects an unknown budget field with 400', async () => {
    const res = await postAllocation(withBudget({ extra: true }));

    expect(res.status).toBe(400);
  });

  it('rejects budgets nested too deeply with 400', async () => {
    const res = await postAllocation({
      ...validBody,
      budgets: nestedBudgets(1000),
    });

    expect(res.status).toBe(400);
  });
});

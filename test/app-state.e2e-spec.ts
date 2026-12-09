import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import type { PrismaService } from '../src/database/prisma.service';
import { restoreDatabaseUrl } from './support/env';
import { startTestDatabase, TestDatabase } from './support/postgres';
import { anyString } from './support/matchers';

interface Budget {
  id: string;
  name: string;
  type: string;
  value: number;
  category: string;
}

interface StateBody {
  version: string;
  salary: number | null;
  budgets: Budget[];
}

interface StoredBody {
  state: StateBody;
  updatedAt: string;
}

const rent: Budget = {
  id: '1',
  name: 'Rent',
  type: 'fixed',
  value: 2000,
  category: 'Housing',
};

const travel: Budget = {
  id: '2',
  name: 'Travel',
  type: 'percentage',
  value: 10,
  category: 'Hobbies',
};

const firstState: StateBody = {
  version: 'v0',
  salary: 5000,
  budgets: [rent, travel],
};

const secondState: StateBody = {
  version: 'v0',
  salary: 3000,
  budgets: [{ ...rent, id: 'other', value: 900 }],
};

const fixtureInput = (
  JSON.parse(
    readFileSync(
      resolve(__dirname, 'fixtures', 'allocation', 'app-state-error.json'),
      'utf8',
    ),
  ) as { input: StateBody }
).input;

const oversizedState: StateBody = {
  version: 'v0',
  salary: 5000,
  budgets: Array.from({ length: 1200 }, (_, index) => ({
    ...rent,
    id: String(index),
    name: 'x'.repeat(100),
  })),
};

function nestedBudgets(depth: number): unknown {
  let budgets: unknown = [rent];
  for (let level = 0; level < depth; level += 1) {
    budgets = [budgets];
  }
  return budgets;
}

function isIsoString(value: string): boolean {
  return new Date(value).toISOString() === value;
}

describe('app state routes', () => {
  const originalUrl = process.env.DATABASE_URL;
  let database: TestDatabase;
  let app: INestApplication<Server>;
  let prisma: PrismaService;

  function http() {
    return request(app.getHttpServer());
  }

  function getState(token: string) {
    return http().get('/app-state').set('Authorization', `Bearer ${token}`);
  }

  function putRaw(token: string, raw: string) {
    return http()
      .put('/app-state')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send(raw);
  }

  function putState(token: string, body: unknown) {
    return http()
      .put('/app-state')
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
    const token = randomUUID();
    await prisma.session.create({
      data: {
        tokenHash: createHash('sha256').update(token).digest('hex'),
        userId: user.id,
        expiresAt: new Date('2099-01-01T00:00:00.000Z'),
      },
    });
    return token;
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
  });

  afterAll(async () => {
    await app?.close();
    await database?.stop();
    restoreDatabaseUrl(originalUrl);
  });

  describe('save and load', () => {
    it('PUT answers 200 with { state, updatedAt }', async () => {
      const token = await logInNewUser();

      const res = await putState(token, firstState);

      const body = res.body as StoredBody;
      expect({
        status: res.status,
        body,
        iso: isIsoString(body.updatedAt),
      }).toEqual({
        status: 200,
        body: { state: firstState, updatedAt: anyString() },
        iso: true,
      });
    });

    it('GET after PUT returns the same state and updatedAt', async () => {
      const token = await logInNewUser();
      const putRes = await putState(token, firstState);

      const res = await getState(token);

      expect([res.status, res.body]).toEqual([200, putRes.body]);
    });

    it('second PUT replaces the whole state', async () => {
      const token = await logInNewUser();
      const first = (await putState(token, firstState)).body as StoredBody;
      await putState(token, secondState);

      const res = await getState(token);

      const body = res.body as StoredBody;
      expect({
        state: body.state,
        notEarlier: Date.parse(body.updatedAt) >= Date.parse(first.updatedAt),
      }).toEqual({ state: secondState, notEarlier: true });
    });
  });

  describe('not found', () => {
    it('GET before any PUT answers 404 with the not-found body', async () => {
      const token = await logInNewUser();

      const res = await getState(token);

      expect([res.status, res.body]).toEqual([
        404,
        { statusCode: 404, message: 'App state not found', error: 'Not Found' },
      ]);
    });

    it("GET by user B after user A's PUT answers 404", async () => {
      const tokenA = await logInNewUser();
      const tokenB = await logInNewUser();
      await putState(tokenA, firstState);

      const res = await getState(tokenB);

      expect(res.status).toBe(404);
    });
  });

  it('PUT with version v1 answers 400', async () => {
    const token = await logInNewUser();

    const res = await putState(token, { ...firstState, version: 'v1' });

    expect(res.status).toBe(400);
  });

  it('PUT with the app-state-error fixture input answers 200 and GET returns it', async () => {
    const token = await logInNewUser();
    const putRes = await putState(token, fixtureInput);

    const res = await getState(token);

    expect([putRes.status, res.status, (res.body as StoredBody).state]).toEqual(
      [200, 200, fixtureInput],
    );
  });

  describe('login required', () => {
    it('GET without a token answers 401', async () => {
      const res = await http().get('/app-state');

      expect(res.status).toBe(401);
    });

    it('PUT without a token answers 401', async () => {
      const res = await http().put('/app-state').send(firstState);

      expect(res.status).toBe(401);
    });
  });

  describe('validation', () => {
    it.each<[string, unknown]>([
      ['salary null', { ...firstState, salary: null }],
      ['negative salary', { ...firstState, salary: -1 }],
      ['extra top-level key', { ...firstState, extra: true }],
      [
        'extra key inside a budget',
        { ...firstState, budgets: [{ ...rent, extra: true }] },
      ],
      ['empty budget id', { ...firstState, budgets: [{ ...rent, id: '' }] }],
      [
        'empty budget name',
        { ...firstState, budgets: [{ ...rent, name: '' }] },
      ],
      [
        'empty budget category',
        { ...firstState, budgets: [{ ...rent, category: '' }] },
      ],
      [
        'budget id with a null character',
        { ...firstState, budgets: [{ ...rent, id: 'a\u0000b' }] },
      ],
      [
        'budget name with a null character',
        { ...firstState, budgets: [{ ...rent, name: 'a\u0000b' }] },
      ],
      [
        'budget category with a null character',
        { ...firstState, budgets: [{ ...rent, category: 'a\u0000b' }] },
      ],
      ['salary as a string', { ...firstState, salary: '5000' }],
      ['budgets null', { ...firstState, budgets: null }],
      ['budgets as an object', { ...firstState, budgets: {} }],
      ['budget that is an array', { ...firstState, budgets: [[rent]] }],
      ['budget that is an empty array', { ...firstState, budgets: [[]] }],
      [
        'budgets nested 1000 arrays deep',
        { ...firstState, budgets: nestedBudgets(1000) },
      ],
      [
        'budget type other than fixed or percentage',
        { ...firstState, budgets: [{ ...rent, type: 'monthly' }] },
      ],
      [
        'negative budget value',
        { ...firstState, budgets: [{ ...rent, value: -1 }] },
      ],
      [
        'duplicate budget ids',
        { ...firstState, budgets: [rent, { ...travel, id: rent.id }] },
      ],
    ])('%s answers 400', async (_, body) => {
      const token = await logInNewUser();

      const res = await putState(token, body);

      expect(res.status).toBe(400);
    });

    it('empty budgets array answers 200', async () => {
      const token = await logInNewUser();

      const res = await putState(token, { ...firstState, budgets: [] });

      expect(res.status).toBe(200);
    });

    it('zero salary and zero budget value answer 200', async () => {
      const token = await logInNewUser();

      const res = await putState(token, {
        ...firstState,
        salary: 0,
        budgets: [{ ...rent, value: 0 }],
      });

      expect(res.status).toBe(200);
    });
  });

  it('PUT with budgets nested 49000 arrays deep answers 400', async () => {
    const token = await logInNewUser();
    const depth = 49000;
    const raw = `{"version":"v0","salary":1,"budgets":${'['.repeat(depth)}${']'.repeat(depth)}}`;

    const res = await putRaw(token, raw);

    expect(res.status).toBe(400);
  });

  it('PUT over 100 kB answers 413 and GET still returns the earlier state', async () => {
    const token = await logInNewUser();
    await putState(token, firstState);

    const putRes = await putState(token, oversizedState);
    const res = await getState(token);

    expect([putRes.status, (res.body as StoredBody).state]).toEqual([
      413,
      firstState,
    ]);
  });
});

import { randomUUID } from 'node:crypto';
import type { TestingModule } from '@nestjs/testing';
import type { AppState } from '../src/app-state/app-state.entity';
import type { AppStateRepository } from '../src/app-state/app-state.repository';
import type { UsersRepository } from '../src/auth/users.repository';
import { restoreDatabaseUrl } from './support/env';
import { startTestDatabase, TestDatabase } from './support/postgres';

const now = new Date('2026-06-15T12:00:00.000Z');
const later = new Date('2026-06-15T13:00:00.000Z');

const stateA: AppState = {
  version: 'v0',
  salary: 5000,
  budgets: [
    {
      id: '1',
      name: 'Rent',
      type: 'fixed',
      value: 2000,
      category: 'Housing',
    },
    {
      id: '2',
      name: 'Travel',
      type: 'percentage',
      value: 10,
      category: 'Hobbies',
    },
  ],
};

const stateB: AppState = {
  version: 'v0',
  salary: 3000,
  budgets: [
    {
      id: 'b',
      name: 'Food',
      type: 'fixed',
      value: 800,
      category: 'Groceries',
    },
  ],
};

describe('app state repository', () => {
  const originalUrl = process.env.DATABASE_URL;
  let database: TestDatabase;
  let moduleRef: TestingModule;
  let appStates: AppStateRepository;
  let users: UsersRepository;

  beforeAll(async () => {
    database = await startTestDatabase();
    process.env.DATABASE_URL = database.url;
    await jest.isolateModulesAsync(async () => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module');
      const appStateModule =
        await import('../src/app-state/app-state.repository');
      const usersModule = await import('../src/auth/users.repository');
      moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      await moduleRef.init();
      appStates = moduleRef.get(appStateModule.AppStateRepository);
      users = moduleRef.get(usersModule.UsersRepository);
    });
  });

  afterAll(async () => {
    await moduleRef?.close();
    await database?.stop();
    restoreDatabaseUrl(originalUrl);
  });

  async function createUserId(): Promise<number> {
    const user = await users.create(`${randomUUID()}@x.test`, 'hash');
    return user!.id;
  }

  it('find returns the saved state and updatedAt for its owner', async () => {
    const userA = await createUserId();
    await appStates.save(userA, stateA, now);

    const found = await appStates.find(userA);

    expect(found).toEqual({ state: stateA, updatedAt: now });
  });

  it('save returns the stored state and updatedAt', async () => {
    const userA = await createUserId();

    const saved = await appStates.save(userA, stateA, now);

    expect(saved).toEqual({ state: stateA, updatedAt: now });
  });

  it('find returns null for another user', async () => {
    const userA = await createUserId();
    const userB = await createUserId();
    await appStates.save(userA, stateA, now);

    const found = await appStates.find(userB);

    expect(found).toBeNull();
  });

  it("save for one user leaves another user's row unchanged", async () => {
    const userA = await createUserId();
    const userB = await createUserId();
    await appStates.save(userA, stateA, now);

    await appStates.save(userB, stateB, later);

    expect(await appStates.find(userA)).toEqual({
      state: stateA,
      updatedAt: now,
    });
  });

  it('save twice replaces the whole state and updatedAt', async () => {
    const userA = await createUserId();
    await appStates.save(userA, stateA, now);

    await appStates.save(userA, stateB, later);

    expect(await appStates.find(userA)).toEqual({
      state: stateB,
      updatedAt: later,
    });
  });

  it('deleting the user deletes their app state', async () => {
    const userA = await createUserId();
    await appStates.save(userA, stateA, now);

    await users.delete(userA);

    expect(await appStates.find(userA)).toBeNull();
  });
});

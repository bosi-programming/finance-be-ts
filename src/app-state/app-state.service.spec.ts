import { type AppState, type StoredAppState } from './app-state.entity';
import {
  AppStateNotFoundError,
  BudgetNotFoundError,
  DuplicateBudgetIdError,
} from './app-state.errors';
import { AppStateRepository } from './app-state.repository';
import { AppStateService } from './app-state.service';

const now = new Date('2026-06-15T12:00:00.000Z');
const userId = 7;
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const state: AppState = {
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

class FakeAppStateRepository extends AppStateRepository {
  readonly rows = new Map<number, StoredAppState>();
  readonly saves: [number, AppState, Date][] = [];

  find(id: number): Promise<StoredAppState | null> {
    const row = this.rows.get(id);
    return Promise.resolve(row ? { ...row } : null);
  }

  save(id: number, saved: AppState, updatedAt: Date): Promise<StoredAppState> {
    this.saves.push([id, saved, updatedAt]);
    const row = { state: saved, updatedAt };
    this.rows.set(id, row);
    return Promise.resolve({ ...row });
  }
}

describe('AppStateService', () => {
  let repository: FakeAppStateRepository;
  let service: AppStateService;

  beforeEach(() => {
    jest.useFakeTimers({ now });
    repository = new FakeAppStateRepository();
    service = new AppStateService(repository);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('save throws DuplicateBudgetIdError for two budgets with one id', async () => {
    const duplicated: AppState = {
      ...state,
      budgets: [state.budgets[0], { ...state.budgets[1], id: '1' }],
    };

    await expect(service.save(userId, duplicated)).rejects.toBeInstanceOf(
      DuplicateBudgetIdError,
    );
  });

  it('save with duplicate budget ids throws a bad-request error and stores nothing', async () => {
    const duplicated: AppState = {
      ...state,
      budgets: [state.budgets[0], { ...state.budgets[1], id: '1' }],
    };

    await expect(service.save(userId, duplicated)).rejects.toMatchObject({
      kind: 'bad-request',
      message: 'Budget id 1 is used more than once',
    });
    expect(repository.saves).toEqual([]);
  });

  it('save stores the state with a Date and returns what it stored', async () => {
    const result = await service.save(userId, state);

    expect({ saves: repository.saves, result }).toEqual({
      saves: [[userId, state, now]],
      result: { state, updatedAt: now },
    });
  });

  it('save accepts an empty budgets array', async () => {
    const empty: AppState = { version: 'v0', salary: 0, budgets: [] };

    const result = await service.save(userId, empty);

    expect(result).toEqual({ state: empty, updatedAt: now });
  });

  it('load returns the stored state of the user', async () => {
    repository.rows.set(userId, { state, updatedAt: now });

    const result = await service.load(userId);

    expect(result).toEqual({ state, updatedAt: now });
  });

  it('load throws AppStateNotFoundError when the user has no row', async () => {
    await expect(service.load(userId)).rejects.toBeInstanceOf(
      AppStateNotFoundError,
    );
  });

  it('load of a missing row throws a not-found error with its message', async () => {
    await expect(service.load(userId)).rejects.toMatchObject({
      kind: 'not-found',
      message: 'App state not found',
    });
  });
  describe('setSalary', () => {
    it('keeps the budgets, changes the salary and saves the whole state', async () => {
      repository.rows.set(userId, {
        state: structuredClone(state),
        updatedAt: new Date(0),
      });

      const result = await service.setSalary(userId, 6000);

      const saved: AppState = { ...state, salary: 6000 };
      expect({ saves: repository.saves, result }).toEqual({
        saves: [[userId, saved, now]],
        result: { state: saved, updatedAt: now },
      });
    });

    it('with no stored state saves an empty v0 state with the salary', async () => {
      const result = await service.setSalary(userId, 6000);

      const saved: AppState = { version: 'v0', salary: 6000, budgets: [] };
      expect({ saves: repository.saves, result }).toEqual({
        saves: [[userId, saved, now]],
        result: { state: saved, updatedAt: now },
      });
    });
  });

  describe('createBudget', () => {
    const food = {
      name: 'Food',
      type: 'fixed' as const,
      value: 800,
      category: 'Home',
    };

    it('appends the budget with a UUID id, returns it and saves the whole state', async () => {
      repository.rows.set(userId, {
        state: structuredClone(state),
        updatedAt: new Date(0),
      });

      const created = await service.createBudget(userId, food);
      const anyUuid: unknown = expect.stringMatching(uuid);

      expect({ created, saves: repository.saves }).toEqual({
        created: { ...food, id: anyUuid },
        saves: [
          [userId, { ...state, budgets: [...state.budgets, created] }, now],
        ],
      });
    });

    it('with no stored state saves an empty v0 state holding the new budget', async () => {
      const created = await service.createBudget(userId, food);

      expect(repository.saves).toEqual([
        [userId, { version: 'v0', salary: 0, budgets: [created] }, now],
      ]);
    });
  });

  describe('updateBudget', () => {
    it('changes only the given fields of the matching budget, returns it and keeps the others', async () => {
      repository.rows.set(userId, {
        state: structuredClone(state),
        updatedAt: new Date(0),
      });

      const updated = await service.updateBudget(userId, '1', { value: 2100 });

      const expected = { ...state.budgets[0], value: 2100 };
      expect({ updated, saves: repository.saves }).toEqual({
        updated: expected,
        saves: [
          [userId, { ...state, budgets: [expected, state.budgets[1]] }, now],
        ],
      });
    });

    it('with an unknown id throws BudgetNotFoundError and saves nothing', async () => {
      repository.rows.set(userId, {
        state: structuredClone(state),
        updatedAt: new Date(0),
      });

      const updating = service.updateBudget(userId, 'nope', { value: 1 });

      await expect(updating).rejects.toBeInstanceOf(BudgetNotFoundError);
      await expect(updating).rejects.toMatchObject({
        kind: 'not-found',
        message: 'Budget nope not found',
      });
      expect(repository.saves).toEqual([]);
    });

    it('with no stored state throws AppStateNotFoundError and saves nothing', async () => {
      await expect(
        service.updateBudget(userId, '1', { value: 1 }),
      ).rejects.toBeInstanceOf(AppStateNotFoundError);
      expect(repository.saves).toEqual([]);
    });
  });

  describe('deleteBudget', () => {
    it('removes the matching budget, returns it and saves the rest', async () => {
      repository.rows.set(userId, {
        state: structuredClone(state),
        updatedAt: new Date(0),
      });

      const removed = await service.deleteBudget(userId, '1');

      expect({ removed, saves: repository.saves }).toEqual({
        removed: state.budgets[0],
        saves: [[userId, { ...state, budgets: [state.budgets[1]] }, now]],
      });
    });

    it('with an unknown id throws BudgetNotFoundError and saves nothing', async () => {
      repository.rows.set(userId, {
        state: structuredClone(state),
        updatedAt: new Date(0),
      });

      await expect(service.deleteBudget(userId, 'nope')).rejects.toBeInstanceOf(
        BudgetNotFoundError,
      );
      expect(repository.saves).toEqual([]);
    });

    it('with no stored state throws AppStateNotFoundError and saves nothing', async () => {
      await expect(service.deleteBudget(userId, '1')).rejects.toBeInstanceOf(
        AppStateNotFoundError,
      );
      expect(repository.saves).toEqual([]);
    });
  });
});

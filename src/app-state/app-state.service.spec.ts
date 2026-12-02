import { type AppState, type StoredAppState } from './app-state.entity';
import {
  AppStateNotFoundError,
  DuplicateBudgetIdError,
} from './app-state.errors';
import { AppStateRepository } from './app-state.repository';
import { AppStateService } from './app-state.service';

const now = new Date('2026-06-15T12:00:00.000Z');
const userId = 7;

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
});

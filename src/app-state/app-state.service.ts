import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  type AppState,
  type Budget,
  type BudgetChanges,
  EMPTY_APP_STATE,
  type NewBudget,
  type StoredAppState,
} from './app-state.entity';
import {
  AppStateNotFoundError,
  BudgetNotFoundError,
  DuplicateBudgetIdError,
} from './app-state.errors';
import { AppStateRepository } from './app-state.repository';

function findDuplicateBudgetId(state: AppState): string | null {
  const seen = new Set<string>();
  for (const budget of state.budgets) {
    if (seen.has(budget.id)) {
      return budget.id;
    }
    seen.add(budget.id);
  }
  return null;
}

function findBudget(state: AppState, id: string): Budget {
  const budget = state.budgets.find((candidate) => candidate.id === id);
  if (budget === undefined) {
    throw new BudgetNotFoundError(id);
  }
  return budget;
}

function withBudgets(state: AppState, budgets: Budget[]): AppState {
  return { ...state, budgets };
}

@Injectable()
export class AppStateService {
  constructor(private readonly repository: AppStateRepository) {}

  async load(userId: number): Promise<StoredAppState> {
    const stored = await this.repository.find(userId);
    if (stored === null) {
      throw new AppStateNotFoundError();
    }
    return stored;
  }

  async save(userId: number, state: AppState): Promise<StoredAppState> {
    const duplicateId = findDuplicateBudgetId(state);
    if (duplicateId !== null) {
      throw new DuplicateBudgetIdError(duplicateId);
    }
    return this.store(userId, state);
  }

  async setSalary(userId: number, salary: number): Promise<StoredAppState> {
    const state = await this.loadOrEmpty(userId);
    return this.store(userId, { ...state, salary });
  }

  async createBudget(userId: number, budget: NewBudget): Promise<Budget> {
    const state = await this.loadOrEmpty(userId);
    const created: Budget = { ...budget, id: randomUUID() };
    await this.store(userId, withBudgets(state, [...state.budgets, created]));
    return created;
  }

  async updateBudget(
    userId: number,
    id: string,
    changes: BudgetChanges,
  ): Promise<Budget> {
    const { state } = await this.load(userId);
    const updated: Budget = { ...findBudget(state, id), ...changes, id };
    const budgets = state.budgets.map((budget) =>
      budget.id === id ? updated : budget,
    );
    await this.store(userId, withBudgets(state, budgets));
    return updated;
  }

  async deleteBudget(userId: number, id: string): Promise<Budget> {
    const { state } = await this.load(userId);
    const removed = findBudget(state, id);
    const budgets = state.budgets.filter((budget) => budget.id !== id);
    await this.store(userId, withBudgets(state, budgets));
    return removed;
  }

  private async loadOrEmpty(userId: number): Promise<AppState> {
    const stored = await this.repository.find(userId);
    return stored === null ? { ...EMPTY_APP_STATE, budgets: [] } : stored.state;
  }

  private store(userId: number, state: AppState): Promise<StoredAppState> {
    return this.repository.save(userId, state, new Date());
  }
}

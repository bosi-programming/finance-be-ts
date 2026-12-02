import { Injectable } from '@nestjs/common';
import { type AppState, type StoredAppState } from './app-state.entity';
import {
  AppStateNotFoundError,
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
    return this.repository.save(userId, state, new Date());
  }
}

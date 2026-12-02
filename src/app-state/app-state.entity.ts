export type BudgetType = 'fixed' | 'percentage';

export interface Budget {
  id: string;
  name: string;
  type: BudgetType;
  value: number;
  category: string;
}

export interface AppState {
  version: 'v0';
  salary: number;
  budgets: Budget[];
}

export interface StoredAppState {
  state: AppState;
  updatedAt: Date;
}

export type NewBudget = Omit<Budget, 'id'>;

export type BudgetChanges = Partial<NewBudget>;

export const EMPTY_APP_STATE: Readonly<AppState> = {
  version: 'v0',
  salary: 0,
  budgets: [],
};

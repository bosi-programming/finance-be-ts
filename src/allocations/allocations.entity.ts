export type AllocationBudgetType = 'fixed' | 'percentage';

export interface AllocationBudget {
  id: string;
  name: string;
  type: AllocationBudgetType;
  value: number;
  category: string;
}

export interface AllocationRequest {
  salary: number;
  budgets: AllocationBudget[];
}

export interface AllocationItem extends AllocationBudget {
  amount: number;
}

export interface AllocationOutcome {
  salary: number;
  fixedTotal: number;
  percentageTotal: number;
  remainder: number;
  remaining: number;
  allocations: AllocationItem[];
  categoryTotals: Record<string, number>;
  error: string | null;
  warning: string | null;
}

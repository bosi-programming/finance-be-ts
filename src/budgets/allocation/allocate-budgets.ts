import {
  type AllocationResult,
  type Budget,
  type BudgetAllocationItem,
  type CategoryTotals,
} from './allocation.types';
import { roundToCents } from './money';
import {
  getFixedBudgetsTotal,
  isFixedOverSalary,
  isPercentageFull,
  isPercentageOver,
} from './plan-checks';

export const ALLOCATION_ERROR_MESSAGE = 'Percentage budgets cannot exceed 100%';
export const ALLOCATION_WARNING_MESSAGE = 'Fixed budgets exceed the salary';

const PERCENT_BASE = 100;

interface Totals {
  percentageTotal: number;
  categoryTotals: CategoryTotals;
}

function roundAllocations(
  budgets: Budget[],
  remainder: number,
): BudgetAllocationItem[] {
  return budgets.map((budget) => ({
    ...budget,
    amount:
      budget.type === 'fixed'
        ? budget.value
        : roundToCents((remainder * budget.value) / PERCENT_BASE),
  }));
}

function giveResidualToLargest(
  allocations: BudgetAllocationItem[],
  remainder: number,
): BudgetAllocationItem[] {
  const percentages = allocations.filter(
    (allocation) => allocation.type === 'percentage',
  );
  const largest = percentages.reduce((top, allocation) =>
    allocation.value > top.value ? allocation : top,
  );
  const allocated = percentages.reduce(
    (sum, allocation) => sum + allocation.amount,
    0,
  );
  const residual = remainder - allocated;
  return allocations.map((allocation) =>
    allocation === largest
      ? { ...allocation, amount: roundToCents(allocation.amount + residual) }
      : allocation,
  );
}

function sumTotals(allocations: BudgetAllocationItem[]): Totals {
  const categoryTotals: CategoryTotals = {};
  let percentageTotal = 0;
  for (const { type, amount, category } of allocations) {
    if (type === 'percentage') {
      percentageTotal += amount;
    }
    categoryTotals[category] = (categoryTotals[category] ?? 0) + amount;
  }
  return { percentageTotal, categoryTotals };
}

export function allocateBudgets(
  salary: number,
  budgets: Budget[],
): AllocationResult {
  const fixedTotal = getFixedBudgetsTotal(budgets);
  const remainder = salary - fixedTotal;
  const isFull = isPercentageFull(budgets);
  const rounded = roundAllocations(budgets, remainder);
  const allocations = isFull
    ? giveResidualToLargest(rounded, remainder)
    : rounded;
  const { percentageTotal, categoryTotals } = sumTotals(allocations);

  return {
    salary,
    fixedTotal,
    percentageTotal,
    remainder,
    remaining: isFull ? 0 : remainder - percentageTotal,
    allocations,
    categoryTotals,
    error: isPercentageOver(budgets) ? ALLOCATION_ERROR_MESSAGE : null,
    warning: isFixedOverSalary(fixedTotal, salary)
      ? ALLOCATION_WARNING_MESSAGE
      : null,
  };
}

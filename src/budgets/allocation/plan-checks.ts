import { type Budget } from './allocation.types';
import { roundToCents } from './money';

export const MAX_PERCENTAGE = 100;
const PERCENT_NOISE_DIGITS = 8;

export function getFixedBudgetsTotal(budgets: Budget[]): number {
  return budgets
    .filter((budget) => budget.type === 'fixed')
    .reduce((sum, budget) => sum + budget.value, 0);
}

export function percentageTotal(budgets: Budget[]): number {
  const total = budgets
    .filter((budget) => budget.type === 'percentage')
    .reduce((sum, budget) => sum + budget.value, 0);
  return Number(total.toFixed(PERCENT_NOISE_DIGITS));
}

export function isPercentageFull(budgets: Budget[]): boolean {
  return percentageTotal(budgets) === MAX_PERCENTAGE;
}

export function isPercentageOver(budgets: Budget[]): boolean {
  return percentageTotal(budgets) > MAX_PERCENTAGE;
}

export function isFixedOverSalary(fixedTotal: number, salary: number): boolean {
  return roundToCents(fixedTotal) > roundToCents(salary);
}

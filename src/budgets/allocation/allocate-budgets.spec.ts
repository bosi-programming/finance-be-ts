import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ALLOCATION_ERROR_MESSAGE,
  ALLOCATION_WARNING_MESSAGE,
  allocateBudgets,
} from './allocate-budgets';
import type { AllocationResult, AppState, Budget } from './allocation.types';

interface AllocationFixture {
  source: string;
  input: AppState;
  expected: AllocationResult;
}

const FIXTURES_DIR = join(__dirname, '../../../test/fixtures/allocation');

const fixtureFiles = readdirSync(FIXTURES_DIR)
  .filter((file) => file.endsWith('.json'))
  .sort();

function readFixture(file: string): AllocationFixture {
  return JSON.parse(
    readFileSync(join(FIXTURES_DIR, file), 'utf8'),
  ) as AllocationFixture;
}

function percentage(id: string, value: number): Budget {
  return { id, name: id, type: 'percentage', value, category: id };
}

function fixed(id: string, value: number): Budget {
  return { id, name: id, type: 'fixed', value, category: id };
}

function amountsOf(result: AllocationResult): number[] {
  return result.allocations.map((allocation) => allocation.amount);
}

describe('allocateBudgets', () => {
  describe('shared fixtures', () => {
    it('fixtures: exactly six files', () => {
      expect(fixtureFiles).toEqual([
        'app-state-error.json',
        'app-state-valid.json',
        'app-state-warning.json',
        'doc-error-percentages-exceed-100.json',
        'doc-valid-plan-with-remaining.json',
        'doc-warning-fixed-exceeds-salary.json',
      ]);
    });

    it.each(fixtureFiles)('fixture %s gives expected result', (file) => {
      const { input, expected } = readFixture(file);

      expect(allocateBudgets(input.salary, input.budgets)).toStrictEqual(
        expected,
      );
    });
  });

  describe('percentage sum', () => {
    it('float-noise percentages count as 100%', () => {
      const result = allocateBudgets(1000, [
        percentage('a', 0.01),
        percentage('b', 70.68),
        percentage('c', 29.31),
      ]);

      expect({ error: result.error, remaining: result.remaining }).toEqual({
        error: null,
        remaining: 0,
      });
    });

    it('percentages of 100.004 give the error and keep amounts', () => {
      const result = allocateBudgets(1000, [
        percentage('a', 50),
        percentage('b', 50.004),
      ]);

      expect({ error: result.error, amounts: amountsOf(result) }).toEqual({
        error: ALLOCATION_ERROR_MESSAGE,
        amounts: [500, 500.04],
      });
    });
  });

  describe('fixed over salary', () => {
    it('fixed equal to salary gives no warning', () => {
      const result = allocateBudgets(5000, [
        fixed('a', 3000),
        fixed('b', 2000),
      ]);

      expect(result.warning).toBeNull();
    });

    it('fixed float noise equal in cents gives no warning', () => {
      const result = allocateBudgets(0.3, [fixed('a', 0.1), fixed('b', 0.2)]);

      expect(result.warning).toBeNull();
    });

    it('fixed one cent over salary gives the warning', () => {
      const result = allocateBudgets(5000, [fixed('a', 5000.01)]);

      expect(result.warning).toBe(ALLOCATION_WARNING_MESSAGE);
    });
  });

  describe('rounding leftover', () => {
    it('leftover goes to the largest percentage budget', () => {
      const result = allocateBudgets(10, [
        percentage('a', 33.33),
        percentage('b', 33.34),
        percentage('c', 33.33),
      ]);

      expect({
        amounts: amountsOf(result),
        percentageTotal: result.percentageTotal,
        remaining: result.remaining,
      }).toEqual({
        amounts: [3.33, 3.34, 3.33],
        percentageTotal: 10,
        remaining: 0,
      });
    });

    it('tie for largest gives the leftover to the first', () => {
      const result = allocateBudgets(1, [
        percentage('a', 33.335),
        percentage('b', 33.335),
        percentage('c', 33.33),
      ]);

      expect(amountsOf(result)).toEqual([0.34, 0.33, 0.33]);
    });

    it('under 100% moves no leftover', () => {
      const result = allocateBudgets(1000, [
        percentage('a', 12.345),
        percentage('b', 50),
      ]);

      expect(amountsOf(result)).toEqual([123.45, 500]);
      expect(result.percentageTotal).toBe(623.45);
      expect(result.remaining).toBeCloseTo(376.55, 10);
    });

    it('full plan gives remaining 0 when amounts miss remainder in floats', () => {
      const result = allocateBudgets(10.1, [
        percentage('a', 10),
        percentage('b', 20),
        percentage('c', 70),
      ]);

      expect({
        amounts: amountsOf(result),
        percentageTotal: result.percentageTotal,
        remaining: result.remaining,
      }).toStrictEqual({
        amounts: [1.01, 2.02, 7.07],
        percentageTotal: 10.100000000000001,
        remaining: 0,
      });
    });
  });

  describe('edge cases', () => {
    it('no budgets gives zero totals and the whole salary remaining', () => {
      expect(allocateBudgets(5000, [])).toStrictEqual({
        salary: 5000,
        fixedTotal: 0,
        percentageTotal: 0,
        remainder: 5000,
        remaining: 5000,
        allocations: [],
        categoryTotals: {},
        error: null,
        warning: null,
      });
    });

    it('budgets in one category add up in categoryTotals', () => {
      const result = allocateBudgets(1000, [
        { ...fixed('a', 100), category: 'Home' },
        { ...fixed('b', 50), category: 'Home' },
        { ...percentage('c', 10), category: 'Fun' },
      ]);

      expect(result.categoryTotals).toStrictEqual({ Home: 150, Fun: 85 });
    });

    it('tiny negative percentage amount rounds to 0, not -0', () => {
      const result = allocateBudgets(0, [
        fixed('a', 0.004),
        percentage('b', 50),
      ]);

      expect(Object.is(amountsOf(result)[1], 0)).toBe(true);
    });

    it('negative half cent rounds away from zero', () => {
      const result = allocateBudgets(0, [
        fixed('a', 0.01),
        percentage('b', 50),
      ]);

      expect(amountsOf(result)).toStrictEqual([0.01, -0.01]);
    });

    it('does not mutate the budgets passed in', () => {
      const budgets = [fixed('a', 2000), percentage('b', 60)];

      allocateBudgets(5000, budgets);

      expect(budgets).toEqual([fixed('a', 2000), percentage('b', 60)]);
    });
  });
});

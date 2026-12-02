import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { allocateBudgets } from '../budgets/allocation/allocate-budgets';
import type {
  AllocationOutcome,
  AllocationRequest,
} from './allocations.entity';
import { AllocationsService } from './allocations.service';

interface AllocationFixture {
  input: AllocationRequest & { version: string };
  expected: AllocationOutcome;
}

const FIXTURES_DIR = join(__dirname, '../../test/fixtures/allocation');

const fixtureFiles = readdirSync(FIXTURES_DIR)
  .filter((file) => file.endsWith('.json'))
  .sort();

function readFixture(file: string): AllocationFixture {
  return JSON.parse(
    readFileSync(join(FIXTURES_DIR, file), 'utf8'),
  ) as AllocationFixture;
}

describe('AllocationsService', () => {
  const service = new AllocationsService();

  it.each(fixtureFiles)(
    'allocate returns the expected result for %s',
    (file) => {
      const { input, expected } = readFixture(file);

      const result = service.allocate({
        salary: input.salary,
        budgets: input.budgets,
      });

      expect(result).toEqual(expected);
    },
  );

  it('allocate returns what allocateBudgets returns', () => {
    const request: AllocationRequest = {
      salary: 4000,
      budgets: [
        { id: 'a', name: 'Rent', type: 'fixed', value: 1500, category: 'Home' },
        {
          id: 'b',
          name: 'Savings',
          type: 'percentage',
          value: 20,
          category: 'Future',
        },
      ],
    };

    const result = service.allocate(request);

    expect(result).toEqual(allocateBudgets(request.salary, request.budgets));
  });
});

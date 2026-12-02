import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StoredAppState } from '../app-state/app-state.entity';
import { AppStateNotFoundError } from '../app-state/app-state.errors';
import type { AppStateService } from '../app-state/app-state.service';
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
  const load = jest.fn();
  const service = new AllocationsService({
    load,
  } as unknown as AppStateService);

  afterEach(() => {
    load.mockReset();
  });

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
  it('allocateStored returns the allocation of the stored state of the user', async () => {
    const stored: StoredAppState = {
      state: {
        version: 'v0',
        salary: 3000,
        budgets: [
          {
            id: 'a',
            name: 'Rent',
            type: 'fixed',
            value: 1000,
            category: 'Home',
          },
          {
            id: 'b',
            name: 'Savings',
            type: 'percentage',
            value: 10,
            category: 'Future',
          },
        ],
      },
      updatedAt: new Date('2026-06-15T12:00:00.000Z'),
    };
    load.mockResolvedValue(stored);

    const result = await service.allocateStored(7);

    expect({ calls: load.mock.calls, result }).toEqual({
      calls: [[7]],
      result: allocateBudgets(3000, stored.state.budgets),
    });
  });

  it('allocateStored rejects with AppStateNotFoundError when nothing is stored', async () => {
    load.mockRejectedValue(new AppStateNotFoundError());

    await expect(service.allocateStored(7)).rejects.toBeInstanceOf(
      AppStateNotFoundError,
    );
  });
});

import { Test } from '@nestjs/testing';
import { AppStateNotFoundError } from '../app-state/app-state.errors';
import type { ToolRequestContext } from '../common/tool-result';
import type { AllocationOutcome } from './allocations.entity';
import { AllocationsService } from './allocations.service';
import { AllocationsTools } from './allocations.tools';

const ctx: ToolRequestContext = {
  getRawRequest: <T>() => ({ userId: 7 }) as T,
};

const outcome: AllocationOutcome = {
  salary: 4000,
  fixedTotal: 1500,
  percentageTotal: 0,
  remainder: 2500,
  remaining: 2500,
  allocations: [
    {
      id: 'a',
      name: 'Rent',
      type: 'fixed',
      value: 1500,
      category: 'Home',
      amount: 1500,
    },
  ],
  categoryTotals: { Home: 1500 },
  error: null,
  warning: null,
};

describe('AllocationsTools', () => {
  let allocateStored: jest.Mock;
  let tools: AllocationsTools;

  beforeEach(async () => {
    allocateStored = jest.fn();
    const moduleRef = await Test.createTestingModule({
      controllers: [AllocationsTools],
      providers: [
        { provide: AllocationsService, useValue: { allocateStored } },
      ],
    }).compile();
    tools = moduleRef.get(AllocationsTools);
  });

  it('calculate_allocation allocates the caller stored state and returns the outcome', async () => {
    allocateStored.mockResolvedValue(outcome);

    const result = await tools.calculateAllocation({}, ctx as never);

    expect({ calls: allocateStored.mock.calls, result }).toStrictEqual({
      calls: [[7]],
      result: { content: [{ type: 'text', text: JSON.stringify(outcome) }] },
    });
  });

  it('calculate_allocation with no stored state returns the not-found tool error', async () => {
    allocateStored.mockRejectedValue(new AppStateNotFoundError());

    const result = await tools.calculateAllocation({}, ctx as never);

    expect(result).toStrictEqual({
      content: [{ type: 'text', text: 'App state not found' }],
      isError: true,
    });
  });
});

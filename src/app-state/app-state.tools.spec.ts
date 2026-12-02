import { Test } from '@nestjs/testing';
import type { ToolRequestContext } from '../common/tool-result';
import type { Budget, StoredAppState } from './app-state.entity';
import { AppStateNotFoundError, BudgetNotFoundError } from './app-state.errors';
import { AppStateService } from './app-state.service';
import { AppStateTools } from './app-state.tools';

const ctx: ToolRequestContext = {
  getRawRequest: <T>() => ({ userId: 7 }) as T,
};

const rent: Budget = {
  id: 'b-1',
  name: 'Rent',
  type: 'fixed',
  value: 2000,
  category: 'Housing',
};

const stored: StoredAppState = {
  state: { version: 'v0', salary: 4000, budgets: [rent] },
  updatedAt: new Date('2026-06-15T12:00:00.000Z'),
};

const storedText = JSON.stringify({
  state: { version: 'v0', salary: 4000, budgets: [rent] },
  updatedAt: '2026-06-15T12:00:00.000Z',
});

describe('AppStateTools', () => {
  let service: {
    load: jest.Mock;
    setSalary: jest.Mock;
    createBudget: jest.Mock;
    updateBudget: jest.Mock;
    deleteBudget: jest.Mock;
  };
  let tools: AppStateTools;

  beforeEach(async () => {
    service = {
      load: jest.fn(),
      setSalary: jest.fn(),
      createBudget: jest.fn(),
      updateBudget: jest.fn(),
      deleteBudget: jest.fn(),
    };
    const moduleRef = await Test.createTestingModule({
      controllers: [AppStateTools],
      providers: [{ provide: AppStateService, useValue: service }],
    }).compile();
    tools = moduleRef.get(AppStateTools);
  });

  it('get_app_state loads the caller state and returns it with an ISO updatedAt', async () => {
    service.load.mockResolvedValue(stored);

    const result = await tools.getAppState({}, ctx as never);

    expect({ calls: service.load.mock.calls, result }).toStrictEqual({
      calls: [[7]],
      result: { content: [{ type: 'text', text: storedText }] },
    });
  });

  it('get_app_state with no stored state returns the not-found tool error', async () => {
    service.load.mockRejectedValue(new AppStateNotFoundError());

    const result = await tools.getAppState({}, ctx as never);

    expect(result).toStrictEqual({
      content: [{ type: 'text', text: 'App state not found' }],
      isError: true,
    });
  });

  it('set_salary sets the caller salary and returns the stored state', async () => {
    service.setSalary.mockResolvedValue(stored);

    const result = await tools.setSalary({ salary: 4000 }, ctx as never);

    expect({ calls: service.setSalary.mock.calls, result }).toStrictEqual({
      calls: [[7, 4000]],
      result: { content: [{ type: 'text', text: storedText }] },
    });
  });

  it('create_budget creates the budget for the caller and returns it', async () => {
    service.createBudget.mockResolvedValue(rent);
    const input = {
      name: 'Rent',
      type: 'fixed' as const,
      value: 2000,
      category: 'Housing',
    };

    const result = await tools.createBudget(input, ctx as never);

    expect({ calls: service.createBudget.mock.calls, result }).toStrictEqual({
      calls: [[7, input]],
      result: { content: [{ type: 'text', text: JSON.stringify(rent) }] },
    });
  });

  it('update_budget passes only the given fields and returns the budget', async () => {
    const updated = { ...rent, value: 2100 };
    service.updateBudget.mockResolvedValue(updated);

    const result = await tools.updateBudget(
      { id: 'b-1', value: 2100 },
      ctx as never,
    );

    expect({ calls: service.updateBudget.mock.calls, result }).toStrictEqual({
      calls: [[7, 'b-1', { value: 2100 }]],
      result: { content: [{ type: 'text', text: JSON.stringify(updated) }] },
    });
  });

  it('delete_budget deletes the budget of the caller and returns it', async () => {
    service.deleteBudget.mockResolvedValue(rent);

    const result = await tools.deleteBudget({ id: 'b-1' }, ctx as never);

    expect({ calls: service.deleteBudget.mock.calls, result }).toStrictEqual({
      calls: [[7, 'b-1']],
      result: { content: [{ type: 'text', text: JSON.stringify(rent) }] },
    });
  });

  it('delete_budget with an unknown id returns the BudgetNotFoundError message as a tool error', async () => {
    service.deleteBudget.mockRejectedValue(new BudgetNotFoundError('nope'));

    const result = await tools.deleteBudget({ id: 'nope' }, ctx as never);

    expect(result).toStrictEqual({
      content: [{ type: 'text', text: 'Budget nope not found' }],
      isError: true,
    });
  });
});

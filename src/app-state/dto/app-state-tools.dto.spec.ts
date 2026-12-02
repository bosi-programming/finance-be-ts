import {
  createBudgetInput,
  deleteBudgetInput,
  setSalaryInput,
  updateBudgetInput,
} from './app-state-tools.dto';

const budget = {
  name: 'Rent',
  type: 'fixed',
  value: 2000,
  category: 'Housing',
};

describe('createBudgetInput', () => {
  it('accepts a valid budget without an id', () => {
    expect(createBudgetInput.safeParse(budget)).toMatchObject({
      success: true,
      data: budget,
    });
  });

  it.each<[string, unknown]>([
    ['empty name', { ...budget, name: '' }],
    ['empty category', { ...budget, category: '' }],
    ['NUL in name', { ...budget, name: 'a\u0000b' }],
    ['NUL in category', { ...budget, category: 'a\u0000b' }],
  ])('rejects %s', (_, input) => {
    expect(createBudgetInput.safeParse(input).success).toBe(false);
  });

  it.each<[string, unknown]>([
    ['negative value', { ...budget, value: -1 }],
    ['NaN value', { ...budget, value: Number.NaN }],
    ['Infinity value', { ...budget, value: Number.POSITIVE_INFINITY }],
    ['unknown type', { ...budget, type: 'monthly' }],
  ])('rejects %s', (_, input) => {
    expect(createBudgetInput.safeParse(input).success).toBe(false);
  });

  it('rejects an id key', () => {
    expect(createBudgetInput.safeParse({ ...budget, id: 'b-1' }).success).toBe(
      false,
    );
  });
});

describe('deleteBudgetInput', () => {
  it('rejects an extra key', () => {
    expect(deleteBudgetInput.safeParse({ id: 'b-1', name: 'x' }).success).toBe(
      false,
    );
  });
});

describe('updateBudgetInput', () => {
  it.each<[string, unknown]>([
    ['id alone', { id: 'b-1' }],
    ['id and value', { id: 'b-1', value: 10 }],
  ])('accepts %s', (_, input) => {
    expect(updateBudgetInput.safeParse(input)).toMatchObject({
      success: true,
      data: input,
    });
  });

  it.each<[string, unknown]>([
    ['empty id', { id: '' }],
    ['negative value', { id: 'b-1', value: -1 }],
  ])('rejects %s', (_, input) => {
    expect(updateBudgetInput.safeParse(input).success).toBe(false);
  });
});

describe('setSalaryInput', () => {
  it('accepts a zero salary', () => {
    expect(setSalaryInput.safeParse({ salary: 0 })).toMatchObject({
      success: true,
      data: { salary: 0 },
    });
  });

  it.each<[string, number]>([
    ['negative salary', -1],
    ['Infinity salary', Number.POSITIVE_INFINITY],
  ])('rejects %s', (_, salary) => {
    expect(setSalaryInput.safeParse({ salary }).success).toBe(false);
  });
});

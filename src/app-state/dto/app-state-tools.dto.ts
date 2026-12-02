import { z } from 'zod';

const NULL_CHARACTER = '\u0000';
const MIN_AMOUNT = 0;
const MIN_TEXT_LENGTH = 1;

const text = z
  .string()
  .min(MIN_TEXT_LENGTH)
  .refine((value) => !value.includes(NULL_CHARACTER), {
    message: 'Must not contain a NUL character',
  });

const amount = z.number().min(MIN_AMOUNT);

const budgetType = z.enum(['fixed', 'percentage']);

export const getAppStateInput = z.strictObject({});

export const setSalaryInput = z.strictObject({ salary: amount });

export const createBudgetInput = z.strictObject({
  name: text,
  type: budgetType,
  value: amount,
  category: text,
});

export const updateBudgetInput = z.strictObject({
  id: text,
  name: text.optional(),
  type: budgetType.optional(),
  value: amount.optional(),
  category: text.optional(),
});

export const deleteBudgetInput = z.strictObject({ id: text });

export type SetSalaryInput = z.infer<typeof setSalaryInput>;
export type CreateBudgetInput = z.infer<typeof createBudgetInput>;
export type UpdateBudgetInput = z.infer<typeof updateBudgetInput>;
export type DeleteBudgetInput = z.infer<typeof deleteBudgetInput>;

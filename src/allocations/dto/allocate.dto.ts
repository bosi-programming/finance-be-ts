import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsString,
  Min,
  NotContains,
  ValidateNested,
} from 'class-validator';
import {
  type AllocationBudget,
  type AllocationBudgetType,
  type AllocationRequest,
} from '../allocations.entity';

const BUDGET_TYPES: readonly AllocationBudgetType[] = ['fixed', 'percentage'];
const MIN_AMOUNT = 0;
const FINITE_NUMBER = { allowNaN: false, allowInfinity: false };
const NULL_CHARACTER = '\u0000';

export class AllocationBudgetDto implements AllocationBudget {
  @IsString()
  @IsNotEmpty()
  @NotContains(NULL_CHARACTER)
  id!: string;

  @IsString()
  @IsNotEmpty()
  @NotContains(NULL_CHARACTER)
  name!: string;

  @IsIn(BUDGET_TYPES)
  type!: AllocationBudgetType;

  @IsNumber(FINITE_NUMBER)
  @Min(MIN_AMOUNT)
  value!: number;

  @IsString()
  @IsNotEmpty()
  @NotContains(NULL_CHARACTER)
  category!: string;
}

export class AllocateDto implements AllocationRequest {
  @IsNumber(FINITE_NUMBER)
  @Min(MIN_AMOUNT)
  salary!: number;

  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => AllocationBudgetDto)
  budgets!: AllocationBudgetDto[];
}

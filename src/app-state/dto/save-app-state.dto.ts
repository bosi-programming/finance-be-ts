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
import { type AppState, type BudgetType } from '../app-state.entity';

const BUDGET_TYPES: readonly BudgetType[] = ['fixed', 'percentage'];
const SUPPORTED_VERSIONS: readonly AppState['version'][] = ['v0'];
const MIN_AMOUNT = 0;
const FINITE_NUMBER = { allowNaN: false, allowInfinity: false };
const NULL_CHARACTER = '\u0000';

export class BudgetDto {
  @IsString()
  @IsNotEmpty()
  @NotContains(NULL_CHARACTER)
  id!: string;

  @IsString()
  @IsNotEmpty()
  @NotContains(NULL_CHARACTER)
  name!: string;

  @IsIn(BUDGET_TYPES)
  type!: BudgetType;

  @IsNumber(FINITE_NUMBER)
  @Min(MIN_AMOUNT)
  value!: number;

  @IsString()
  @IsNotEmpty()
  @NotContains(NULL_CHARACTER)
  category!: string;
}

export class SaveAppStateDto implements AppState {
  @IsIn(SUPPORTED_VERSIONS)
  version!: AppState['version'];

  @IsNumber(FINITE_NUMBER)
  @Min(MIN_AMOUNT)
  salary!: number;

  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => BudgetDto)
  budgets!: BudgetDto[];
}

import { Ctx, Payload } from '@nestjs/microservices';
import { McpController, type McpContext, Tool } from '@rekog/mcp-nest';
import { runTool, type ToolResult, toolUserId } from '../common/tool-result';
import { AppStateService } from './app-state.service';
import { toAppStateResponse } from './dto/app-state-response.dto';
import {
  type CreateBudgetInput,
  createBudgetInput,
  type DeleteBudgetInput,
  deleteBudgetInput,
  getAppStateInput,
  type SetSalaryInput,
  setSalaryInput,
  type UpdateBudgetInput,
  updateBudgetInput,
} from './dto/app-state-tools.dto';

@McpController()
export class AppStateTools {
  constructor(private readonly appStateService: AppStateService) {}

  @Tool({
    name: 'get_app_state',
    description: "Read the caller's salary and budgets.",
    parameters: getAppStateInput,
  })
  getAppState(
    @Payload() _input: Record<string, never>,
    @Ctx() ctx: McpContext,
  ): Promise<ToolResult> {
    return runTool(async () =>
      toAppStateResponse(await this.appStateService.load(toolUserId(ctx))),
    );
  }

  @Tool({
    name: 'set_salary',
    description: "Set the caller's monthly salary.",
    parameters: setSalaryInput,
  })
  setSalary(
    @Payload() input: SetSalaryInput,
    @Ctx() ctx: McpContext,
  ): Promise<ToolResult> {
    return runTool(async () =>
      toAppStateResponse(
        await this.appStateService.setSalary(toolUserId(ctx), input.salary),
      ),
    );
  }

  @Tool({
    name: 'create_budget',
    description:
      'Add a budget. type is fixed (an amount) or percentage (of the salary). Returns the budget with its new id.',
    parameters: createBudgetInput,
  })
  createBudget(
    @Payload() input: CreateBudgetInput,
    @Ctx() ctx: McpContext,
  ): Promise<ToolResult> {
    return runTool(() =>
      this.appStateService.createBudget(toolUserId(ctx), input),
    );
  }

  @Tool({
    name: 'update_budget',
    description:
      'Change any of name, type, value or category of the budget with this id.',
    parameters: updateBudgetInput,
  })
  updateBudget(
    @Payload() input: UpdateBudgetInput,
    @Ctx() ctx: McpContext,
  ): Promise<ToolResult> {
    const { id, ...changes } = input;
    return runTool(() =>
      this.appStateService.updateBudget(toolUserId(ctx), id, changes),
    );
  }

  @Tool({
    name: 'delete_budget',
    description: 'Remove the budget with this id. Returns the removed budget.',
    parameters: deleteBudgetInput,
  })
  deleteBudget(
    @Payload() input: DeleteBudgetInput,
    @Ctx() ctx: McpContext,
  ): Promise<ToolResult> {
    return runTool(() =>
      this.appStateService.deleteBudget(toolUserId(ctx), input.id),
    );
  }
}

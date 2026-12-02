import { Ctx, Payload } from '@nestjs/microservices';
import { McpController, type McpContext, Tool } from '@rekog/mcp-nest';
import { runTool, type ToolResult, toolUserId } from '../common/tool-result';
import { AllocationsService } from './allocations.service';
import { calculateAllocationInput } from './dto/calculate-allocation.dto';

@McpController()
export class AllocationsTools {
  constructor(private readonly allocationsService: AllocationsService) {}

  @Tool({
    name: 'calculate_allocation',
    description:
      "Split the caller's stored salary across their stored budgets, with totals per category and any error or warning.",
    parameters: calculateAllocationInput,
  })
  calculateAllocation(
    @Payload() _input: Record<string, never>,
    @Ctx() ctx: McpContext,
  ): Promise<ToolResult> {
    return runTool(() =>
      this.allocationsService.allocateStored(toolUserId(ctx)),
    );
  }
}

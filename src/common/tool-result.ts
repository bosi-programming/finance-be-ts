import { DomainError } from './domain-error';
import { type AuthenticatedRequest } from './session.decorators';

export interface ToolResult {
  content: { type: 'text'; text: string }[];
  isError?: true;
}

export interface ToolRequestContext {
  getRawRequest<T = unknown>(): T | undefined;
}

const NO_USER_MESSAGE = 'MCP request has no user';

function textResult(text: string): ToolResult {
  return { content: [{ type: 'text', text }] };
}

export function toolUserId(ctx: ToolRequestContext): number {
  const userId = ctx.getRawRequest<Partial<AuthenticatedRequest>>()?.userId;
  if (typeof userId !== 'number') {
    throw new Error(NO_USER_MESSAGE);
  }
  return userId;
}

export async function runTool(work: () => unknown): Promise<ToolResult> {
  try {
    return textResult(JSON.stringify(await work()));
  } catch (error) {
    if (error instanceof DomainError) {
      return { ...textResult(error.message), isError: true };
    }
    throw error;
  }
}

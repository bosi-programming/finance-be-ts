import { SetMetadata } from '@nestjs/common';
export const MCP_RESOURCE = 'mcp-resource';
export const McpResource = () => SetMetadata(MCP_RESOURCE, true);
export abstract class AccessTokenVerifier {
  abstract verify(token: string): Promise<number | null>;
  abstract challenge(): string;
}

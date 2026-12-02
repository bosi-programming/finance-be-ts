import { Controller } from '@nestjs/common';
import { McpHttpControllerFor } from '@rekog/mcp-nest';
import { mcpTransport } from './mcp.server';

@Controller('mcp')
export class McpHttpController extends McpHttpControllerFor(mcpTransport) {}

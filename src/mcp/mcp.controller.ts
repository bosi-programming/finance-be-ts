import { McpResource } from '../common/mcp-resource';
import { Controller } from '@nestjs/common';
import { McpHttpControllerFor } from '@rekog/mcp-nest';
import { mcpTransport } from './mcp.server';

@McpResource()
@Controller('mcp')
export class McpHttpController extends McpHttpControllerFor(mcpTransport) {}

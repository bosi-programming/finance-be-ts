import { Module } from '@nestjs/common';
import { McpHttpController } from './mcp.controller';

@Module({ controllers: [McpHttpController] })
export class McpModule {}

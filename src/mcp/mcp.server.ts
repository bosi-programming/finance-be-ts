import { type INestApplication } from '@nestjs/common';
import { McpStrategy, StreamableHttpTransport } from '@rekog/mcp-nest';

const SERVER_NAME = 'finance-be';
const SERVER_VERSION = '0.0.1';

export const mcpTransport = new StreamableHttpTransport();

export const mcpStrategy = new McpStrategy({
  name: SERVER_NAME,
  version: SERVER_VERSION,
  transports: [mcpTransport],
});

export async function startMcpServer(app: INestApplication): Promise<void> {
  app.connectMicroservice({ strategy: mcpStrategy });
  await app.startAllMicroservices();
}

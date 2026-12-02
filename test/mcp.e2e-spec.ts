import { createHash, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { allocateBudgets } from '../src/budgets/allocation/allocate-budgets';
import type { PrismaService } from '../src/database/prisma.service';
import { restoreDatabaseUrl } from './support/env';
import { startTestDatabase, TestDatabase } from './support/postgres';

interface Budget {
  id: string;
  name: string;
  type: 'fixed' | 'percentage';
  value: number;
  category: string;
}

interface StoredBody {
  state: { version: string; salary: number; budgets: Budget[] };
  updatedAt: string;
}

interface ToolCallResult {
  content: { type: string; text: string }[];
  isError?: boolean;
}

interface RpcBody {
  result?: ToolCallResult;
}

const rent = {
  name: 'Rent',
  type: 'fixed' as const,
  value: 1000,
  category: 'Housing',
};

function rpcBody(res: request.Response): RpcBody {
  if (res.type === 'text/event-stream') {
    const data = res.text
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice('data:'.length).trim())
      .join('');
    return JSON.parse(data) as RpcBody;
  }
  return res.body as RpcBody;
}

function textOf(res: request.Response): string {
  return rpcBody(res).result?.content[0]?.text ?? '';
}

function isToolError(res: request.Response): boolean {
  return rpcBody(res).result?.isError === true;
}

describe('MCP server', () => {
  const originalUrl = process.env.DATABASE_URL;
  let database: TestDatabase;
  let app: INestApplication;
  let prisma: PrismaService;

  function post(body: object, token?: string) {
    const req = request(app.getHttpServer())
      .post('/mcp')
      .set('Content-Type', 'application/json')
      .set('Accept', 'application/json, text/event-stream');
    return token
      ? req.set('Authorization', `Bearer ${token}`).send(body)
      : req.send(body);
  }

  function toolCall(name: string, args: object) {
    return {
      jsonrpc: '2.0',
      id: randomUUID(),
      method: 'tools/call',
      params: { name, arguments: args },
    };
  }

  async function initialize(token: string): Promise<void> {
    await post(
      {
        jsonrpc: '2.0',
        id: randomUUID(),
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'e2e', version: '0.0.1' },
        },
      },
      token,
    );
  }

  async function callTool(token: string, name: string, args: object = {}) {
    await initialize(token);
    return post(toolCall(name, args), token);
  }

  async function logInNewUser(): Promise<string> {
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@x.test`,
        passwordHash: 'hash',
        confirmedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    });
    const token = randomUUID();
    await prisma.session.create({
      data: {
        tokenHash: createHash('sha256').update(token).digest('hex'),
        userId: user.id,
        expiresAt: new Date('2099-01-01T00:00:00.000Z'),
      },
    });
    return token;
  }

  beforeAll(async () => {
    database = await startTestDatabase();
    process.env.DATABASE_URL = database.url;
    await jest.isolateModulesAsync(async () => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module');
      const { configureApp } = await import('../src/common/configure-app');
      const { startMcpServer } = await import('../src/mcp/mcp.server');
      const prismaModule = await import('../src/database/prisma.service');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = configureApp(moduleRef.createNestApplication({ logger: false }));
      await startMcpServer(app);
      await app.init();
      prisma = app.get(prismaModule.PrismaService);
    });
  });

  afterAll(async () => {
    await app?.close();
    await database?.stop();
    restoreDatabaseUrl(originalUrl);
  });

  it('create_budget then get_app_state shows the budget with the returned id', async () => {
    const token = await logInNewUser();
    const created = await callTool(token, 'create_budget', rent);
    const budget = JSON.parse(textOf(created)) as Budget;

    const res = await callTool(token, 'get_app_state');

    expect({
      status: res.status,
      budgets: (JSON.parse(textOf(res)) as StoredBody).state.budgets,
    }).toEqual({
      status: 200,
      budgets: [{ ...rent, id: budget.id }],
    });
  });

  it('user B does not see the budget of user A', async () => {
    const tokenA = await logInNewUser();
    const tokenB = await logInNewUser();
    await callTool(tokenA, 'create_budget', rent);

    const before = await callTool(tokenB, 'get_app_state');
    const createdB = await callTool(tokenB, 'create_budget', {
      ...rent,
      name: 'Gym',
    });
    const after = await callTool(tokenB, 'get_app_state');

    expect({
      beforeError: isToolError(before),
      beforeText: textOf(before),
      budgets: (JSON.parse(textOf(after)) as StoredBody).state.budgets,
    }).toEqual({
      beforeError: true,
      beforeText: 'App state not found',
      budgets: [JSON.parse(textOf(createdB)) as Budget],
    });
  });

  it('delete_budget with an unknown id returns a tool error and keeps the state', async () => {
    const token = await logInNewUser();
    await callTool(token, 'create_budget', rent);
    const before = await callTool(token, 'get_app_state');

    const res = await callTool(token, 'delete_budget', { id: 'nope' });
    const after = await callTool(token, 'get_app_state');

    expect({
      isError: isToolError(res),
      state: JSON.parse(textOf(after)) as StoredBody,
    }).toEqual({
      isError: true,
      state: JSON.parse(textOf(before)) as StoredBody,
    });
  });

  it('update_budget changes the value that get_app_state then shows', async () => {
    const token = await logInNewUser();
    const created = await callTool(token, 'create_budget', rent);
    const budget = JSON.parse(textOf(created)) as Budget;

    const res = await callTool(token, 'update_budget', {
      id: budget.id,
      value: 1200,
    });
    const after = await callTool(token, 'get_app_state');

    expect({
      isError: isToolError(res),
      budgets: (JSON.parse(textOf(after)) as StoredBody).state.budgets,
    }).toEqual({
      isError: false,
      budgets: [{ ...budget, value: 1200 }],
    });
  });

  it('update_budget with a negative value returns a tool error and keeps the state', async () => {
    const token = await logInNewUser();
    const created = await callTool(token, 'create_budget', rent);
    const budget = JSON.parse(textOf(created)) as Budget;
    const before = await callTool(token, 'get_app_state');

    const res = await callTool(token, 'update_budget', {
      id: budget.id,
      value: -1,
    });
    const after = await callTool(token, 'get_app_state');

    expect({
      isError: isToolError(res),
      state: JSON.parse(textOf(after)) as StoredBody,
    }).toEqual({
      isError: true,
      state: JSON.parse(textOf(before)) as StoredBody,
    });
  });

  it('create_budget with a negative value returns a tool error and saves nothing', async () => {
    const token = await logInNewUser();

    const res = await callTool(token, 'create_budget', { ...rent, value: -1 });
    const after = await callTool(token, 'get_app_state');

    expect({
      isError: isToolError(res),
      afterText: textOf(after),
    }).toEqual({ isError: true, afterText: 'App state not found' });
  });

  it('calculate_allocation returns the allocation of the stored state', async () => {
    const token = await logInNewUser();
    await callTool(token, 'set_salary', { salary: 3000 });
    const created = await callTool(token, 'create_budget', rent);
    const budget = JSON.parse(textOf(created)) as Budget;

    const res = await callTool(token, 'calculate_allocation');

    expect(JSON.parse(textOf(res))).toEqual(allocateBudgets(3000, [budget]));
  });

  it('tools/call without Authorization answers 401', async () => {
    const res = await post(toolCall('get_app_state', {}));

    expect(res.status).toBe(401);
  });

  it('tools/call with an unknown token answers 401', async () => {
    const res = await post(toolCall('get_app_state', {}), randomUUID());

    expect(res.status).toBe(401);
  });
});

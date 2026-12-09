import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import type { PrismaService } from '../../src/database/prisma.service';
import type { ClientsService } from '../../src/oauth/clients.service';
import type { TokensService } from '../../src/oauth/tokens.service';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { hash } from 'argon2';
import request from 'supertest';

export const issuer = process.env.PUBLIC_URL!;
export const resource = `${issuer}/mcp`;
export const callback = 'http://127.0.0.1:31842/callback';
export const challengeHeader = `Bearer resource_metadata="${issuer}/.well-known/oauth-protected-resource/mcp"`;

export async function newCredentials(db: PrismaService, confirmed = true) {
  const email = `${randomUUID()}@x.test`;
  const password = randomUUID();
  await db.user.create({
    data: {
      email,
      passwordHash: await hash(password),
      confirmedAt: confirmed ? new Date() : null,
    },
  });
  return { email, password };
}

export interface OAuthErrorBody {
  error: string;
  error_description: string;
}

export type ClientBody = Awaited<ReturnType<ClientsService['register']>>;
export type TokenBody = Awaited<ReturnType<TokensService['exchange']>>;

interface Flow {
  client: request.Response;
  params: Record<string, string> & { client_id: string; state: string };
  login(credentials: object, overrides?: object): request.Test;
  exchange(code: string, overrides?: object): request.Test;
  issue(credentials: object): Promise<string>;
}

export async function newFlow(app: INestApplication<Server>): Promise<Flow> {
  const http = request(app.getHttpServer());
  const client = await http
    .post('/oauth/register')
    .send({
      client_name: 'Test <client>',
      application_type: 'native',
      redirect_uris: [callback],
      grant_types: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_method: 'none',
    })
    .expect(201);
  const { client_id } = client.body as ClientBody;
  const verifier = randomBytes(32).toString('base64url');
  const params = {
    client_id,
    redirect_uri: callback,
    state: randomUUID(),
    resource,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    response_type: 'code',
    scope: 'mcp',
  };
  const login = (credentials: object, overrides: object = {}) =>
    http
      .post('/oauth/authorize')
      .type('form')
      .send({ ...params, ...overrides, ...credentials });
  const exchange = (code: string, overrides: object = {}) =>
    http
      .post('/oauth/token')
      .type('form')
      .send({
        grant_type: 'authorization_code',
        client_id,
        code,
        resource,
        redirect_uri: callback,
        code_verifier: verifier,
        ...overrides,
      });
  const issue = async (credentials: object) => {
    const res = await login(credentials)
      .set('Origin', new URL(issuer).origin)
      .expect(303);
    const url = new URL(res.headers.location);
    expect(url.searchParams.get('state')).toBe(params.state);
    expect(url.origin + url.pathname).toBe(callback);
    return url.searchParams.get('code')!;
  };
  return { params, client, login, exchange, issue };
}

export async function accessToken(
  app: INestApplication<Server>,
  db: PrismaService,
): Promise<string> {
  const flow = await newFlow(app);
  const code = await flow.issue(await newCredentials(db));
  const result = await flow.exchange(code).expect(200);
  return (result.body as TokenBody).access_token;
}

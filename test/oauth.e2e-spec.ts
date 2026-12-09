import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import request from 'supertest';
import type { LoginResponseDto } from '../src/auth/dto/login-response.dto';
import type { PrismaService } from '../src/database/prisma.service';
import { restoreDatabaseUrl } from './support/env';
import { startTestDatabase, type TestDatabase } from './support/postgres';
import {
  callback,
  challengeHeader,
  issuer,
  resource,
  newFlow,
  newCredentials,
  type OAuthErrorBody,
  type TokenBody,
} from './support/oauth';

describe('OAuth for MCP', () => {
  const original = process.env.DATABASE_URL;
  let db: TestDatabase, app: INestApplication<Server>, prisma: PrismaService;
  let flow: Awaited<ReturnType<typeof newFlow>>,
    credentials: Awaited<ReturnType<typeof newCredentials>>;
  const http = () => request(app.getHttpServer());
  const digest = (value: string) =>
    createHash('sha256').update(value).digest('hex');
  beforeAll(async () => {
    db = await startTestDatabase();
    process.env.DATABASE_URL = db.url;
    await jest.isolateModulesAsync(async () => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module');
      const { configureApp } = await import('../src/common/configure-app');
      const mod = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = configureApp(
        mod.createNestApplication<INestApplication<Server>>({ logger: false }),
      );
      await app.init();
      prisma = app.get(
        (await import('../src/database/prisma.service')).PrismaService,
      );
    });
    credentials = await newCredentials(prisma);
    flow = await newFlow(app);
  });
  afterAll(async () => {
    await app?.close();
    await db?.stop();
    restoreDatabaseUrl(original);
  });
  it('discovers canonical resource and server endpoints without a login', async () => {
    for (const path of [
      '/.well-known/oauth-protected-resource',
      '/.well-known/oauth-protected-resource/mcp',
    ]) {
      const res = await http()
        .get(path)
        .set('Host', 'other.example')
        .expect(200);
      expect(res.body).toMatchObject({
        resource,
        authorization_servers: [issuer],
        scopes_supported: ['mcp'],
      });
    }
    const res = await http()
      .get('/.well-known/oauth-authorization-server')
      .expect(200);
    expect(res.body).toMatchObject({
      issuer,
      authorization_endpoint: `${issuer}/oauth/authorize`,
      token_endpoint: `${issuer}/oauth/token`,
      registration_endpoint: `${issuer}/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
    });
    expect(res.body).not.toHaveProperty(
      'client_id_metadata_document_supported',
    );
    expect(flow.client.body).toMatchObject({
      grant_types: ['authorization_code'],
      token_endpoint_auth_method: 'none',
    });
  });
  it.each([
    'http://remote.example/cb',
    'https://client.test/#fragment',
    'javascript:bad',
    'http://localhost.other.test/cb',
  ])('rejects callback %s', async (uri) => {
    await http()
      .post('/oauth/register')
      .send({ redirect_uris: [uri] })
      .expect(400)
      .expect((res) =>
        expect((res.body as OAuthErrorBody).error).toBe('invalid_redirect_uri'),
      );
  });
  it('shows who gets access and escapes untrusted text in the form', async () => {
    const res = await http()
      .get('/oauth/authorize')
      .query({ ...flow.params, state: '"><test>' })
      .expect(200);
    expect(res.text).toContain('Test &lt;client&gt;');
    expect(res.text).toContain(new URL(callback).host);
    expect(res.text).toContain('&quot;&gt;&lt;test&gt;');
    expect(res.text).toContain('type="password"');
  });
  it.each([{ client_id: 'unknown' }, { redirect_uri: callback + '/other' }])(
    'never redirects to an untrusted callback: %j',
    async (overrides) => {
      const params = { ...flow.params, ...overrides };
      for (const req of [
        http().get('/oauth/authorize').query(params),
        flow.login(credentials, overrides),
      ]) {
        const res = await req.expect(400);
        expect(res.headers.location).toBeUndefined();
      }
    },
  );
  it.each([
    [{ resource: issuer }, 'invalid_target'],
    [{ code_challenge_method: 'plain' }, 'invalid_request'],
    [{ response_type: 'token' }, 'unsupported_response_type'],
    [{ state: '' }, 'invalid_request'],
    [{ scope: 'other' }, 'invalid_scope'],
  ] as const)(
    'returns a protocol error at the registered callback: %j',
    async (overrides, error) => {
      const res = await flow.login(credentials, overrides).expect(303);
      const location = new URL(res.headers.location);
      expect(location.searchParams.get('error')).toBe(error);
      expect(location.searchParams.has('code')).toBe(false);
    },
  );
  it('rejects cross-origin browser form posts', async () => {
    await flow
      .login(credentials)
      .set('Origin', 'https://other.example')
      .expect(400);
  });
  it('redisplays login without issuing a code for invalid or unconfirmed credentials', async () => {
    const count = await prisma.oAuthCode.count();
    for (const input of [
      { ...credentials, password: 'wrong-password' },
      await newCredentials(prisma, false),
    ]) {
      const res = await flow.login(input).expect(200);
      expect(res.text).toContain('Login failed');
      expect(res.text).not.toContain(input.password);
      expect(res.headers.location).toBeUndefined();
    }
    expect(await prisma.oAuthCode.count()).toBe(count);
  });
  it.each([
    [{ code_verifier: 'A'.repeat(43) }, 'invalid_grant'],
    [{ redirect_uri: callback + '/' }, 'invalid_grant'],
    [{ resource: issuer }, 'invalid_target'],
    [{ client_id: 'unknown' }, 'invalid_client'],
  ] as const)(
    'spends the code even if redemption fails: %j',
    async (overrides, error) => {
      const code = await flow.issue(credentials);
      const res = await flow.exchange(code, overrides).expect(400);
      expect((res.body as OAuthErrorBody).error).toBe(error);
      await flow
        .exchange(code)
        .expect(400)
        .expect((r) =>
          expect((r.body as OAuthErrorBody).error).toBe('invalid_grant'),
        );
    },
  );
  it('binds the code to the registered client that requested it', async () => {
    const other = await newFlow(app);
    const code = await flow.issue(credentials);
    await flow
      .exchange(code, { client_id: other.params.client_id })
      .expect(400)
      .expect((r) =>
        expect((r.body as OAuthErrorBody).error).toBe('invalid_grant'),
      );
  });
  it('rejects an expired authorization code', async () => {
    const code = await flow.issue(credentials);
    const where = { codeHash: digest(code) };
    const row = await prisma.oAuthCode.findUniqueOrThrow({ where });
    expect(row.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(600000);
    expect(row.expiresAt.getTime() - Date.now()).toBeGreaterThan(590000);
    await prisma.oAuthCode.update({ where, data: { expiresAt: new Date(0) } });
    await flow
      .exchange(code)
      .expect(400)
      .expect((res) =>
        expect((res.body as OAuthErrorBody).error).toBe('invalid_grant'),
      );
  });
  it('concurrent redemptions yield only one bearer token, without refresh', async () => {
    const code = await flow.issue(credentials);
    const responses = await Promise.all([
      flow.exchange(code),
      flow.exchange(code),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 400]);
    const success = responses.find((r) => r.status === 200)!;
    expect(success.body).toMatchObject({
      token_type: 'Bearer',
      expires_in: 2592000,
      scope: 'mcp',
    });
    expect(success.body).not.toHaveProperty('refresh_token');
    expect(success.headers['cache-control']).toBe('no-store');
  });
  it('keeps REST sessions and MCP access tokens separate; checks resource and expiry', async () => {
    const session = (
      (await http().post('/auth/login').send(credentials).expect(200))
        .body as LoginResponseDto
    ).token;
    const token = (
      (await flow.exchange(await flow.issue(credentials)).expect(200))
        .body as TokenBody
    ).access_token;
    await http()
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    await http()
      .get('/auth/me')
      .set('Authorization', `Bearer ${session}`)
      .expect(200);
    const rejected = (t: string) =>
      http()
        .post('/mcp')
        .set('Authorization', `Bearer ${t}`)
        .send({})
        .expect(401)
        .expect('WWW-Authenticate', challengeHeader);
    await rejected(session);
    const where = { tokenHash: digest(token) };
    await prisma.oAuthToken.update({
      where,
      data: { resource: `${issuer}/${randomUUID()}` },
    });
    await rejected(token);
    await prisma.oAuthToken.update({
      where,
      data: { resource, expiresAt: new Date(0) },
    });
    await rejected(token);
  });
});

import { createHash, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import type { PrismaService } from '../src/database/prisma.service';
import {
  clearMessages,
  listMessages,
  readMessage,
  startMailpit,
  TestMailpit,
} from './support/mailpit';
import { startTestDatabase, TestDatabase } from './support/postgres';
import { anyNumber, anyString } from './support/matchers';

const keys = ['DATABASE_URL', 'SMTP_HOST', 'SMTP_PORT'] as const;
const password = 'password1';

function uniqueEmail(): string {
  return `${randomUUID()}@x.test`;
}

describe('auth routes', () => {
  const original = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );
  let database: TestDatabase;
  let mailpit: TestMailpit;
  let app: INestApplication<Server>;
  let prisma: PrismaService;

  function http() {
    return request(app.getHttpServer());
  }

  function signUp(email: string, pass = password) {
    return http().post('/auth/sign-up').send({ email, password: pass });
  }

  function logIn(email: string) {
    return http().post('/auth/login').send({ email, password });
  }

  function me(token: string) {
    return http().get('/auth/me').set('Authorization', `Bearer ${token}`);
  }

  async function confirmPath(): Promise<string> {
    const list = await listMessages(mailpit);
    const message = await readMessage(mailpit, list.messages[0].ID);
    const match =
      /http:\/\/localhost:3000(\/auth\/confirm\?token=[A-Za-z0-9_-]+)/.exec(
        message.Text,
      );
    return match![1];
  }

  async function signUpConfirmed(email: string): Promise<void> {
    await signUp(email);
    await http().get(await confirmPath());
  }

  beforeAll(async () => {
    database = await startTestDatabase();
    mailpit = await startMailpit();
    Object.assign(process.env, {
      DATABASE_URL: database.url,
      SMTP_HOST: mailpit.host,
      SMTP_PORT: String(mailpit.smtpPort),
    });
    await jest.isolateModulesAsync(async () => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module');
      const { configureApp } = await import('../src/common/configure-app');
      const prismaModule = await import('../src/database/prisma.service');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = configureApp(
        moduleRef.createNestApplication<INestApplication<Server>>({
          logger: false,
        }),
      );
      await app.init();
      prisma = app.get(prismaModule.PrismaService);
    });
  });

  beforeEach(async () => {
    await clearMessages(mailpit);
  });

  afterAll(async () => {
    await app?.close();
    await mailpit?.stop();
    await database?.stop();
    for (const key of keys) {
      delete process.env[key];
    }
    Object.assign(
      process.env,
      Object.fromEntries(
        Object.entries(original).filter(([, value]) => value !== undefined),
      ),
    );
  });

  it('sign-up with "a@x.test, b@x.test" answers 400 and sends no email', async () => {
    const res = await signUp('a@x.test, b@x.test');

    expect(res.status).toBe(400);
    expect((await listMessages(mailpit)).total).toBe(0);
  });

  it('sign-up with "Name <a@x.test>" answers 400 and sends no email', async () => {
    const res = await signUp('Name <a@x.test>');

    expect(res.status).toBe(400);
    expect((await listMessages(mailpit)).total).toBe(0);
  });

  it('full flow: sign-up, Mailpit link, confirm, login, me, logout, then me answers 401', async () => {
    const email = uniqueEmail();

    const signUpRes = await signUp(email);
    const confirmRes = await http().get(await confirmPath());
    const loginRes = await logIn(email);
    const token = (loginRes.body as { token: string }).token;
    const meRes = await me(token);
    const logoutRes = await http()
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    const afterLogout = await me(token);

    expect({
      signUp: [signUpRes.status, signUpRes.text],
      confirm: [
        confirmRes.status,
        confirmRes.headers['content-type'],
        confirmRes.text,
      ],
      login: [loginRes.status, loginRes.body],
      me: [meRes.status, meRes.body],
      logout: logoutRes.status,
      afterLogout: afterLogout.status,
    }).toEqual({
      signUp: [201, ''],
      confirm: [
        200,
        expect.stringContaining('text/html'),
        expect.stringContaining('Email confirmed'),
      ],
      login: [200, { token: anyString() }],
      me: [200, { userId: anyNumber() }],
      logout: 204,
      afterLogout: 401,
    });
  });

  it('login before confirm answers 403', async () => {
    const email = uniqueEmail();
    await signUp(email);

    const res = await logIn(email);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      statusCode: 403,
      message: 'Email is not confirmed',
      error: 'Forbidden',
    });
  });

  it('sign-up of a taken email answers 409', async () => {
    const email = uniqueEmail();
    await signUp(email);

    const res = await signUp(email);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      statusCode: 409,
      message: 'Email is already registered',
      error: 'Conflict',
    });
  });

  it('sign-up with a 7-character password answers 400', async () => {
    const res = await signUp(uniqueEmail(), 'passwor');

    expect(res.status).toBe(400);
    expect((await listMessages(mailpit)).total).toBe(0);
  });

  it('me with no token answers 401', async () => {
    const res = await http().get('/auth/me');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      statusCode: 401,
      message: 'Unauthorized',
      error: 'Unauthorized',
    });
  });

  it('login with an empty email answers 400', async () => {
    const res = await http().post('/auth/login').send({ email: '', password });

    expect(res.status).toBe(400);
  });

  it('login with an empty password answers 400', async () => {
    const res = await http()
      .post('/auth/login')
      .send({ email: uniqueEmail(), password: '' });

    expect(res.status).toBe(400);
  });

  it('confirm with no token answers 400', async () => {
    const res = await http().get('/auth/confirm');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      statusCode: 400,
      message: ['token should not be empty', 'token must be a string'],
      error: 'Bad Request',
    });
  });

  it('confirm with an empty token answers 400', async () => {
    const res = await http().get('/auth/confirm?token=');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      statusCode: 400,
      message: ['token should not be empty'],
      error: 'Bad Request',
    });
  });

  it('sign-up with spaces around the email answers 201 and mails the trimmed address', async () => {
    const email = uniqueEmail();

    const res = await signUp(`  ${email.toUpperCase()} `);

    const list = await listMessages(mailpit);
    const message = await readMessage(mailpit, list.messages[0].ID);
    expect([res.status, message.To[0].Address]).toEqual([201, email]);
  });

  it('me with an expired session answers 401', async () => {
    const email = uniqueEmail();
    await signUpConfirmed(email);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const token = randomUUID();
    await prisma.session.create({
      data: {
        tokenHash: createHash('sha256').update(token).digest('hex'),
        userId: user.id,
        expiresAt: new Date('2020-01-01T00:00:00.000Z'),
      },
    });

    const res = await me(token);

    expect(res.status).toBe(401);
  });

  it('second click on a confirm link answers 400', async () => {
    await signUp(uniqueEmail());
    const path = await confirmPath();
    await http().get(path);

    const res = await http().get(path);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      statusCode: 400,
      message: 'Confirmation link is invalid or expired',
      error: 'Bad Request',
    });
  });

  it('GET /health with no token answers 200', async () => {
    const res = await http().get('/health');

    expect(res.status).toBe(200);
  });
});

import { createServer } from 'node:net';
import type { TestingModule } from '@nestjs/testing';
import type { EmailSender } from '../src/email/email.service';
import {
  clearMessages,
  listMessages,
  MailpitMessage,
  readMessage,
  startMailpit,
  TestMailpit,
} from './support/mailpit';

const keys = [
  'DATABASE_URL',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_SECURITY',
  'SMTP_USERNAME',
  'SMTP_PASSWORD',
  'SMTP_FROM',
] as const;

type EmailEnv = Partial<Record<(typeof keys)[number], string>>;

const from = 'Finance <finance@localhost>';

function setEnv(env: EmailEnv): void {
  for (const key of keys) {
    delete process.env[key];
  }
  Object.assign(process.env, {
    DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/finance',
    SMTP_SECURITY: 'none',
    SMTP_FROM: from,
    ...env,
  });
}

function serverEnv(mailpit: TestMailpit) {
  return { SMTP_HOST: mailpit.host, SMTP_PORT: String(mailpit.smtpPort) };
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as { port: number };
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return address.port;
}

async function onlyMessage(mailpit: TestMailpit): Promise<MailpitMessage> {
  const list = await listMessages(mailpit);
  expect(list.total).toBe(1);
  return readMessage(mailpit, list.messages[0].ID);
}

interface CompiledApp {
  moduleRef: TestingModule;
  sender: EmailSender;
  SmtpEmailSender: abstract new (...args: never[]) => unknown;
}

describe('EmailSender over SMTP', () => {
  const original = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );
  const modules: TestingModule[] = [];
  let mailpit: TestMailpit;
  let authMailpit: TestMailpit;

  async function compileAppModule(env: EmailEnv): Promise<CompiledApp> {
    setEnv(env);
    let compiled: CompiledApp | undefined;
    await jest.isolateModulesAsync(async () => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module');
      const emailService = await import('../src/email/email.service');
      const { SmtpEmailSender } =
        await import('../src/email/email.smtp-service');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      modules.push(moduleRef);
      compiled = {
        moduleRef,
        sender: moduleRef.get(emailService.EmailSender),
        SmtpEmailSender,
      };
    });
    return compiled!;
  }

  async function senderFor(env: EmailEnv): Promise<EmailSender> {
    return (await compileAppModule(env)).sender;
  }

  beforeAll(async () => {
    mailpit = await startMailpit();
    authMailpit = await startMailpit({
      MP_SMTP_AUTH: 'user:secret',
      MP_SMTP_AUTH_ALLOW_INSECURE: 'true',
    });
  });

  beforeEach(async () => {
    await clearMessages(mailpit);
    await clearMessages(authMailpit);
  });

  afterAll(async () => {
    await Promise.all(modules.map((moduleRef) => moduleRef.close()));
    await mailpit?.stop();
    await authMailpit?.stop();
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

  it('AppModule binds EmailSender to SmtpEmailSender', async () => {
    const { sender, SmtpEmailSender } = await compileAppModule(
      serverEnv(mailpit),
    );

    expect(sender).toBeInstanceOf(SmtpEmailSender);
  });

  it('send delivers to, subject, text and from to Mailpit', async () => {
    const sender = await senderFor(serverEnv(mailpit));

    await sender.send('someone@example.com', 'Confirm your email', 'Hello');

    const message = await onlyMessage(mailpit);
    expect({
      from: message.From,
      to: message.To.map((to) => to.Address),
      subject: message.Subject,
      text: message.Text.trimEnd(),
    }).toEqual({
      from: { Name: 'Finance', Address: 'finance@localhost' },
      to: ['someone@example.com'],
      subject: 'Confirm your email',
      text: 'Hello',
    });
  });

  it('send rejects when no server listens on the port', async () => {
    const sender = await senderFor({
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(await freePort()),
    });

    await expect(
      sender.send('someone@example.com', 'Subject', 'Text'),
    ).rejects.toMatchObject({ code: 'ESOCKET' });
  });

  it('send with the right login delivers through a Mailpit that requires a login', async () => {
    const sender = await senderFor({
      ...serverEnv(authMailpit),
      SMTP_USERNAME: 'user',
      SMTP_PASSWORD: 'secret',
    });

    await sender.send('someone@example.com', 'With login', 'Hello');

    const message = await onlyMessage(authMailpit);
    expect(message.Subject).toBe('With login');
  });

  it('send with a wrong password rejects with EAUTH', async () => {
    const sender = await senderFor({
      ...serverEnv(authMailpit),
      SMTP_USERNAME: 'user',
      SMTP_PASSWORD: 'wrong',
    });

    await expect(
      sender.send('someone@example.com', 'Subject', 'Text'),
    ).rejects.toMatchObject({ code: 'EAUTH' });
  });
});

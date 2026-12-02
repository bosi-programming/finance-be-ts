import { createHash } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { EmailSender } from '../email/email.service';
import { type EmailToken, type Session, type User } from './auth.entity';
import {
  EmailNotConfirmedError,
  EmailTakenError,
  InvalidConfirmTokenError,
  InvalidCredentialsError,
} from './auth.errors';
import { AuthService } from './auth.service';
import { EmailTokensRepository } from './email-tokens.repository';
import { SessionsRepository } from './sessions.repository';
import { UsersRepository } from './users.repository';

const now = new Date('2026-06-15T12:00:00.000Z');
const oneDayAfter = new Date('2026-06-16T12:00:00.000Z');
const thirtyDaysAfter = new Date('2026-07-15T12:00:00.000Z');
const oneSecondBefore = new Date('2026-06-15T11:59:59.000Z');
const password = 'correct horse';

function sha256(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

class FakeUsersRepository extends UsersRepository {
  readonly rows = new Map<number, User>();
  readonly lookups: string[] = [];
  private nextId = 1;

  create(email: string, passwordHash: string): Promise<User | null> {
    const taken = [...this.rows.values()].some((row) => row.email === email);
    if (taken) {
      return Promise.resolve(null);
    }
    const user = { id: this.nextId++, email, passwordHash, confirmedAt: null };
    this.rows.set(user.id, user);
    return Promise.resolve({ ...user });
  }

  findByEmail(email: string): Promise<User | null> {
    this.lookups.push(email);
    const user = [...this.rows.values()].find((row) => row.email === email);
    return Promise.resolve(user ? { ...user } : null);
  }

  markConfirmed(userId: number, at: Date): Promise<void> {
    const user = this.rows.get(userId);
    if (user) {
      user.confirmedAt = at;
    }
    return Promise.resolve();
  }

  delete(userId: number): Promise<void> {
    this.rows.delete(userId);
    return Promise.resolve();
  }
}

class FakeTokenStore {
  readonly rows = new Map<string, Session>();

  create(tokenHash: string, userId: number, expiresAt: Date): Promise<void> {
    this.rows.set(tokenHash, { tokenHash, userId, expiresAt });
    return Promise.resolve();
  }

  findValid(tokenHash: string, at: Date): Promise<Session | null> {
    const row = this.rows.get(tokenHash);
    return Promise.resolve(
      row && row.expiresAt.getTime() > at.getTime() ? { ...row } : null,
    );
  }

  delete(tokenHash: string): Promise<void> {
    this.rows.delete(tokenHash);
    return Promise.resolve();
  }
}

class FakeSessionsRepository extends SessionsRepository {
  readonly store = new FakeTokenStore();

  create(tokenHash: string, userId: number, expiresAt: Date): Promise<void> {
    return this.store.create(tokenHash, userId, expiresAt);
  }

  findValid(tokenHash: string, at: Date): Promise<Session | null> {
    return this.store.findValid(tokenHash, at);
  }

  delete(tokenHash: string): Promise<void> {
    return this.store.delete(tokenHash);
  }
}

class FakeEmailTokensRepository extends EmailTokensRepository {
  readonly store = new FakeTokenStore();
  failure: Error | null = null;

  create(tokenHash: string, userId: number, expiresAt: Date): Promise<void> {
    if (this.failure) {
      return Promise.reject(this.failure);
    }
    return this.store.create(tokenHash, userId, expiresAt);
  }

  findValid(tokenHash: string, at: Date): Promise<EmailToken | null> {
    return this.store.findValid(tokenHash, at);
  }

  delete(tokenHash: string): Promise<void> {
    return this.store.delete(tokenHash);
  }
}

interface SentEmail {
  to: string;
  subject: string;
  text: string;
}

class FakeEmailSender extends EmailSender {
  readonly sent: SentEmail[] = [];
  failure: Error | null = null;

  send(to: string, subject: string, text: string): Promise<void> {
    if (this.failure) {
      return Promise.reject(this.failure);
    }
    this.sent.push({ to, subject, text });
    return Promise.resolve();
  }
}

describe('AuthService', () => {
  let service: AuthService;
  let users: FakeUsersRepository;
  let sessions: FakeSessionsRepository;
  let emailTokens: FakeEmailTokensRepository;
  let sender: FakeEmailSender;

  function lastToken(): string {
    const text = sender.sent[sender.sent.length - 1].text;
    return /token=([A-Za-z0-9_-]+)/.exec(text)![1];
  }

  async function signUpConfirmed(email: string): Promise<void> {
    await service.signUp(email, password);
    await service.confirm(lastToken());
  }

  beforeEach(async () => {
    jest.useFakeTimers({
      now,
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    });
    users = new FakeUsersRepository();
    sessions = new FakeSessionsRepository();
    emailTokens = new FakeEmailTokensRepository();
    sender = new FakeEmailSender();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersRepository, useValue: users },
        { provide: SessionsRepository, useValue: sessions },
        { provide: EmailTokensRepository, useValue: emailTokens },
        { provide: EmailSender, useValue: sender },
        {
          provide: ConfigService,
          useValue: new ConfigService({ PUBLIC_URL: 'http://app.test' }),
        },
      ],
    }).compile();
    service = moduleRef.get(AuthService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('logIn', () => {
    it('logIn rejects an unconfirmed user with the right password with EmailNotConfirmedError', async () => {
      await service.signUp('a@x.test', password);

      const result = service.logIn('a@x.test', password);

      await expect(result).rejects.toBeInstanceOf(EmailNotConfirmedError);
      await expect(result).rejects.toMatchObject({
        kind: 'forbidden',
        message: 'Email is not confirmed',
      });
    });

    it('logIn rejects an unconfirmed user with a wrong password with InvalidCredentialsError', async () => {
      await service.signUp('a@x.test', password);

      await expect(
        service.logIn('a@x.test', 'wrong password'),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);
    });

    it('logIn rejects an unknown email with InvalidCredentialsError', async () => {
      const result = service.logIn('nobody@x.test', password);

      await expect(result).rejects.toBeInstanceOf(InvalidCredentialsError);
      await expect(result).rejects.toMatchObject({
        kind: 'unauthorized',
        message: 'Email or password is wrong',
      });
    });

    it('logIn rejects a wrong password of a confirmed user with InvalidCredentialsError', async () => {
      await signUpConfirmed('a@x.test');

      const result = service.logIn('a@x.test', 'wrong password');

      await expect(result).rejects.toBeInstanceOf(InvalidCredentialsError);
      await expect(result).rejects.toMatchObject({
        kind: 'unauthorized',
        message: 'Email or password is wrong',
      });
    });

    it('logIn of a confirmed user returns a token and stores its SHA-256 hash with a 30-day expiry', async () => {
      await signUpConfirmed('a@x.test');

      const token = await service.logIn('a@x.test', password);

      expect(sessions.store.rows.get(sha256(token))).toEqual({
        tokenHash: sha256(token),
        userId: 1,
        expiresAt: thirtyDaysAfter,
      });
    });

    it('logIn accepts the password signUp hashed', async () => {
      await signUpConfirmed('a@x.test');

      await expect(service.logIn('a@x.test', password)).resolves.toMatch(
        /^[A-Za-z0-9_-]{43}$/,
      );
    });

    it('logIn trims and lower-cases the email before users.findByEmail', async () => {
      await signUpConfirmed('a@x.test');
      users.lookups.length = 0;

      await service.logIn(' A@x.test ', password);

      expect(users.lookups).toEqual(['a@x.test']);
    });
  });

  describe('signUp', () => {
    it('signUp stores an email token hash expiring 24 hours ahead and mails the confirm link', async () => {
      await service.signUp('a@x.test', password);

      const token = lastToken();
      expect(emailTokens.store.rows.get(sha256(token))).toEqual({
        tokenHash: sha256(token),
        userId: 1,
        expiresAt: oneDayAfter,
      });
      expect(sender.sent).toEqual([
        {
          to: 'a@x.test',
          subject: 'Confirm your email',
          text: expect.stringContaining(
            `http://app.test/auth/confirm?token=${token}`,
          ) as unknown,
        },
      ]);
    });

    it('signUp stores an argon2id hash, not the password', async () => {
      await service.signUp('a@x.test', password);

      expect(users.rows.get(1)?.passwordHash).toMatch(/^\$argon2id\$/);
    });

    it('signUp trims and lower-cases the email before users.create and mails that address', async () => {
      await service.signUp('  A@x.test ', password);

      expect([users.rows.get(1)?.email, sender.sent[0].to]).toEqual([
        'a@x.test',
        'a@x.test',
      ]);
    });

    it('signUp of a taken email in another case rejects with EmailTakenError', async () => {
      await service.signUp('a@x.test', password);

      const result = service.signUp('A@x.test', password);

      await expect(result).rejects.toBeInstanceOf(EmailTakenError);
      await expect(result).rejects.toMatchObject({
        kind: 'conflict',
        message: 'Email is already registered',
      });
    });

    it('signUp deletes the new user and rethrows when EmailSender.send rejects', async () => {
      const failure = new Error('smtp down');
      sender.failure = failure;

      await expect(service.signUp('a@x.test', password)).rejects.toBe(failure);
      expect(users.rows.size).toBe(0);
    });

    it('signUp deletes the new user and rethrows when emailTokens.create rejects', async () => {
      const failure = new Error('database down');
      emailTokens.failure = failure;

      await expect(service.signUp('a@x.test', password)).rejects.toBe(failure);
      expect(users.rows.size).toBe(0);
    });

    it('signUp mails a text saying the link expires in 24 hours', async () => {
      await service.signUp('a@x.test', password);

      expect(sender.sent[0].text).toContain('The link expires in 24 hours.');
    });
  });

  describe('confirm', () => {
    it('confirm marks the user confirmed and deletes the token', async () => {
      await service.signUp('a@x.test', password);
      const token = lastToken();

      await service.confirm(token);

      expect([
        users.rows.get(1)?.confirmedAt,
        emailTokens.store.rows.has(sha256(token)),
      ]).toEqual([now, false]);
    });

    it('confirm rejects an expired token with InvalidConfirmTokenError', async () => {
      await service.signUp('a@x.test', password);
      await emailTokens.create(sha256('expired-token'), 1, oneSecondBefore);

      const result = service.confirm('expired-token');

      await expect(result).rejects.toBeInstanceOf(InvalidConfirmTokenError);
      await expect(result).rejects.toMatchObject({
        kind: 'bad-request',
        message: 'Confirmation link is invalid or expired',
      });
    });

    it('confirm rejects an unknown token with InvalidConfirmTokenError', async () => {
      await expect(service.confirm('unknown-token')).rejects.toBeInstanceOf(
        InvalidConfirmTokenError,
      );
    });

    it('confirm rejects a token already used with InvalidConfirmTokenError', async () => {
      await service.signUp('a@x.test', password);
      const token = lastToken();
      await service.confirm(token);

      await expect(service.confirm(token)).rejects.toBeInstanceOf(
        InvalidConfirmTokenError,
      );
    });
  });

  describe('sessions', () => {
    it('logOut deletes the session of the token', async () => {
      await signUpConfirmed('a@x.test');
      const token = await service.logIn('a@x.test', password);

      await service.logOut(token);

      expect(sessions.store.rows.has(sha256(token))).toBe(false);
    });

    it('verify returns the userId of a valid session', async () => {
      await signUpConfirmed('a@x.test');
      const token = await service.logIn('a@x.test', password);

      await expect(service.verify(token)).resolves.toBe(1);
    });

    it('verify returns null for an unknown session', async () => {
      await expect(service.verify('unknown-token')).resolves.toBeNull();
    });

    it('verify returns null for an expired session', async () => {
      await service.signUp('a@x.test', password);
      await sessions.create(sha256('expired-token'), 1, oneSecondBefore);

      await expect(service.verify('expired-token')).resolves.toBeNull();
    });
  });

  it('me returns the userId it is given', () => {
    expect(service.me(7)).toEqual({ userId: 7 });
  });
});

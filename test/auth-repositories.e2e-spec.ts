import { randomUUID } from 'node:crypto';
import type { TestingModule } from '@nestjs/testing';
import type { UsersRepository } from '../src/auth/users.repository';
import type { SessionsRepository } from '../src/auth/sessions.repository';
import type { EmailTokensRepository } from '../src/auth/email-tokens.repository';
import type { PrismaService } from '../src/database/prisma.service';
import { restoreDatabaseUrl } from './support/env';
import { startTestDatabase, TestDatabase } from './support/postgres';
import { anyNumber } from './support/matchers';

const now = new Date('2026-06-15T12:00:00.000Z');
const oneSecondBefore = new Date('2026-06-15T11:59:59.000Z');
const oneHourAfter = new Date('2026-06-15T13:00:00.000Z');

function uniqueEmail(): string {
  return `${randomUUID()}@x.test`;
}

function uniqueHash(): string {
  return randomUUID();
}

describe('auth repositories', () => {
  const originalUrl = process.env.DATABASE_URL;
  let database: TestDatabase;
  let moduleRef: TestingModule;
  let users: UsersRepository;
  let sessions: SessionsRepository;
  let emailTokens: EmailTokensRepository;
  let prisma: PrismaService;
  let pgClasses: {
    PgUsersRepository: abstract new (...args: never[]) => unknown;
    PgSessionsRepository: abstract new (...args: never[]) => unknown;
    PgEmailTokensRepository: abstract new (...args: never[]) => unknown;
  };

  beforeAll(async () => {
    database = await startTestDatabase();
    process.env.DATABASE_URL = database.url;
    await jest.isolateModulesAsync(async () => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module');
      const usersModule = await import('../src/auth/users.repository');
      const sessionsModule = await import('../src/auth/sessions.repository');
      const emailTokensModule =
        await import('../src/auth/email-tokens.repository');
      const { PgUsersRepository } =
        await import('../src/auth/users.pg-repository');
      const { PgSessionsRepository } =
        await import('../src/auth/sessions.pg-repository');
      const { PgEmailTokensRepository } =
        await import('../src/auth/email-tokens.pg-repository');
      const prismaModule = await import('../src/database/prisma.service');
      moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      await moduleRef.init();
      users = moduleRef.get(usersModule.UsersRepository);
      sessions = moduleRef.get(sessionsModule.SessionsRepository);
      emailTokens = moduleRef.get(emailTokensModule.EmailTokensRepository);
      prisma = moduleRef.get(prismaModule.PrismaService);
      pgClasses = {
        PgUsersRepository,
        PgSessionsRepository,
        PgEmailTokensRepository,
      };
    });
  });

  afterAll(async () => {
    await moduleRef?.close();
    await database?.stop();
    restoreDatabaseUrl(originalUrl);
  });

  async function createUserId(): Promise<number> {
    const user = await users.create(uniqueEmail(), 'hash');
    return user!.id;
  }

  describe('users', () => {
    it('users: create returns the new user', async () => {
      const email = uniqueEmail();

      const user = await users.create(email, 'hash');

      expect(user).toEqual({
        id: anyNumber(),
        email,
        passwordHash: 'hash',
        confirmedAt: null,
      });
    });

    it('users: create with a taken email returns null and keeps one row', async () => {
      const email = uniqueEmail();
      await users.create(email, 'hash');

      const second = await users.create(email, 'other-hash');

      expect(second).toBeNull();
      expect(await prisma.user.count({ where: { email } })).toBe(1);
    });

    it('users: findByEmail returns the stored user', async () => {
      const email = uniqueEmail();
      const created = await users.create(email, 'hash');

      const found = await users.findByEmail(email);

      expect(found).toEqual({
        id: created!.id,
        email,
        passwordHash: 'hash',
        confirmedAt: null,
      });
    });

    it('users: findByEmail returns null for an unknown email', async () => {
      const found = await users.findByEmail(uniqueEmail());

      expect(found).toBeNull();
    });

    it('users: markConfirmed sets confirmedAt', async () => {
      const email = uniqueEmail();
      const created = await users.create(email, 'hash');

      await users.markConfirmed(created!.id, now);

      const found = await users.findByEmail(email);
      expect(found?.confirmedAt).toEqual(now);
    });

    it('users: create rejects when the insert fails for a reason other than a taken email', async () => {
      await expect(
        users.create(uniqueEmail(), 'hash\u0000'),
      ).rejects.toBeDefined();
    });

    it('users: markConfirmed of an unknown user id resolves', async () => {
      await expect(
        users.markConfirmed(2_147_483_647, now),
      ).resolves.toBeUndefined();
    });

    it('users: delete removes the user and its email tokens and sessions', async () => {
      const email = uniqueEmail();
      const created = await users.create(email, 'hash');
      const sessionHash = uniqueHash();
      const emailTokenHash = uniqueHash();
      await sessions.create(sessionHash, created!.id, oneHourAfter);
      await emailTokens.create(emailTokenHash, created!.id, oneHourAfter);

      await users.delete(created!.id);

      expect([
        await users.findByEmail(email),
        await sessions.findValid(sessionHash, now),
        await emailTokens.findValid(emailTokenHash, now),
      ]).toEqual([null, null, null]);
    });

    it('users: delete of an unknown user id resolves', async () => {
      await expect(users.delete(2_147_483_647)).resolves.toBeUndefined();
    });
  });

  describe('sessions', () => {
    it('sessions: findValid returns a session before expiry', async () => {
      const userId = await createUserId();
      const tokenHash = uniqueHash();
      await sessions.create(tokenHash, userId, oneHourAfter);

      const session = await sessions.findValid(tokenHash, now);

      expect(session).toEqual({ tokenHash, userId, expiresAt: oneHourAfter });
    });

    it('sessions: findValid returns null after expiry', async () => {
      const userId = await createUserId();
      const tokenHash = uniqueHash();
      await sessions.create(tokenHash, userId, oneSecondBefore);

      expect(await sessions.findValid(tokenHash, now)).toBeNull();
    });

    it('sessions: findValid returns null when expiresAt equals now', async () => {
      const userId = await createUserId();
      const tokenHash = uniqueHash();
      await sessions.create(tokenHash, userId, now);

      expect(await sessions.findValid(tokenHash, now)).toBeNull();
    });

    it('sessions: findValid returns null for an unknown hash', async () => {
      expect(await sessions.findValid(uniqueHash(), now)).toBeNull();
    });

    it('sessions: delete removes the session', async () => {
      const userId = await createUserId();
      const tokenHash = uniqueHash();
      await sessions.create(tokenHash, userId, oneHourAfter);

      await sessions.delete(tokenHash);

      expect(await sessions.findValid(tokenHash, now)).toBeNull();
    });

    it('sessions: delete of an unknown hash resolves', async () => {
      await expect(sessions.delete(uniqueHash())).resolves.toBeUndefined();
    });
  });

  describe('email tokens', () => {
    it('email tokens: findValid returns a token before expiry', async () => {
      const userId = await createUserId();
      const tokenHash = uniqueHash();
      await emailTokens.create(tokenHash, userId, oneHourAfter);

      const token = await emailTokens.findValid(tokenHash, now);

      expect(token).toEqual({ tokenHash, userId, expiresAt: oneHourAfter });
    });

    it('email tokens: findValid returns null after expiry', async () => {
      const userId = await createUserId();
      const tokenHash = uniqueHash();
      await emailTokens.create(tokenHash, userId, oneSecondBefore);

      expect(await emailTokens.findValid(tokenHash, now)).toBeNull();
    });

    it('email tokens: findValid returns null when expiresAt equals now', async () => {
      const userId = await createUserId();
      const tokenHash = uniqueHash();
      await emailTokens.create(tokenHash, userId, now);

      expect(await emailTokens.findValid(tokenHash, now)).toBeNull();
    });

    it('email tokens: findValid returns null for an unknown hash', async () => {
      expect(await emailTokens.findValid(uniqueHash(), now)).toBeNull();
    });

    it('email tokens: delete removes the token', async () => {
      const userId = await createUserId();
      const tokenHash = uniqueHash();
      await emailTokens.create(tokenHash, userId, oneHourAfter);

      await emailTokens.delete(tokenHash);

      expect(await emailTokens.findValid(tokenHash, now)).toBeNull();
    });

    it('email tokens: delete of an unknown hash resolves', async () => {
      await expect(emailTokens.delete(uniqueHash())).resolves.toBeUndefined();
    });
  });

  describe('cascade', () => {
    it('cascade: deleting a user removes its sessions and email tokens', async () => {
      const userId = await createUserId();
      const sessionHash = uniqueHash();
      const emailTokenHash = uniqueHash();
      await sessions.create(sessionHash, userId, oneHourAfter);
      await emailTokens.create(emailTokenHash, userId, oneHourAfter);

      await prisma.user.delete({ where: { id: userId } });

      expect(await sessions.findValid(sessionHash, now)).toBeNull();
      expect(await emailTokens.findValid(emailTokenHash, now)).toBeNull();
    });
  });

  describe('wiring', () => {
    it('wiring: AppModule binds the three repositories to their Prisma versions', () => {
      expect(users).toBeInstanceOf(pgClasses.PgUsersRepository);
      expect(sessions).toBeInstanceOf(pgClasses.PgSessionsRepository);
      expect(emailTokens).toBeInstanceOf(pgClasses.PgEmailTokensRepository);
    });
  });
});

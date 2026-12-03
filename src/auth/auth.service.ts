import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { hash, verify } from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { type Env } from '../common/env';
import { SessionVerifier } from '../common/session-verifier';
import { EmailSender } from '../email/email.service';
import { type CurrentUser, type User } from './auth.entity';
import {
  EmailNotConfirmedError,
  EmailTakenError,
  InvalidConfirmTokenError,
  InvalidCredentialsError,
} from './auth.errors';
import { EmailTokensRepository } from './email-tokens.repository';
import { SessionsRepository } from './sessions.repository';
import { UsersRepository } from './users.repository';

const TOKEN_BYTES = 32;
const HOUR_MS = 60 * 60 * 1000;
const CONFIRM_TOKEN_TTL_HOURS = 24;
const CONFIRM_TOKEN_TTL_MS = CONFIRM_TOKEN_TTL_HOURS * HOUR_MS;
const SESSION_TTL_MS = 30 * 24 * HOUR_MS;
const CONFIRM_SUBJECT = 'Confirm your email';

function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

function newToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function expiresIn(ttlMs: number): Date {
  return new Date(Date.now() + ttlMs);
}

function confirmText(link: string): string {
  return `Open this link to confirm your email:\n\n${link}\n\nThe link expires in ${CONFIRM_TOKEN_TTL_HOURS} hours.`;
}

@Injectable()
export class AuthService implements SessionVerifier {
  constructor(
    private readonly users: UsersRepository,
    private readonly sessions: SessionsRepository,
    private readonly emailTokens: EmailTokensRepository,
    private readonly emailSender: EmailSender,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async signUp(email: string, password: string): Promise<void> {
    const address = normaliseEmail(email);
    const user = await this.users.create(address, await hash(password));
    if (user === null) {
      throw new EmailTakenError();
    }
    try {
      await this.sendConfirmLink(user);
    } catch (error) {
      await this.users.delete(user.id);
      throw error;
    }
  }

  async confirm(token: string): Promise<void> {
    const tokenHash = hashToken(token);
    const emailToken = await this.emailTokens.findValid(tokenHash, new Date());
    if (emailToken === null) {
      throw new InvalidConfirmTokenError();
    }
    await this.users.markConfirmed(emailToken.userId, new Date());
    await this.emailTokens.delete(tokenHash);
  }

  async checkCredentials(
    email: string,
    password: string,
  ): Promise<number | 'invalid' | 'unconfirmed'> {
    const user = await this.users.findByEmail(normaliseEmail(email));
    if (user === null || !(await verify(user.passwordHash, password))) {
      return 'invalid';
    }
    if (user.confirmedAt === null) {
      return 'unconfirmed';
    }
    return user.id;
  }

  async logIn(email: string, password: string): Promise<string> {
    const userId = await this.checkCredentials(email, password);
    if (userId === 'invalid') throw new InvalidCredentialsError();
    if (userId === 'unconfirmed') throw new EmailNotConfirmedError();
    const token = newToken();
    await this.sessions.create(
      hashToken(token),
      userId,
      expiresIn(SESSION_TTL_MS),
    );
    return token;
  }

  async logOut(token: string): Promise<void> {
    await this.sessions.delete(hashToken(token));
  }

  me(userId: number): CurrentUser {
    return { userId };
  }

  async verify(token: string): Promise<number | null> {
    const session = await this.sessions.findValid(hashToken(token), new Date());
    return session?.userId ?? null;
  }

  private async sendConfirmLink(user: User): Promise<void> {
    const token = newToken();
    await this.emailTokens.create(
      hashToken(token),
      user.id,
      expiresIn(CONFIRM_TOKEN_TTL_MS),
    );
    const publicUrl = this.config.get('PUBLIC_URL', { infer: true });
    const link = `${publicUrl}/auth/confirm?token=${token}`;
    await this.emailSender.send(user.email, CONFIRM_SUBJECT, confirmText(link));
  }
}

import { type Session } from './auth.entity';

export abstract class SessionsRepository {
  abstract create(
    tokenHash: string,
    userId: number,
    expiresAt: Date,
  ): Promise<void>;
  abstract findValid(tokenHash: string, now: Date): Promise<Session | null>;
  abstract delete(tokenHash: string): Promise<void>;
}

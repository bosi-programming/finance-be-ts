import { type EmailToken } from './auth.entity';

export abstract class EmailTokensRepository {
  abstract create(
    tokenHash: string,
    userId: number,
    expiresAt: Date,
  ): Promise<void>;
  abstract findValid(tokenHash: string, now: Date): Promise<EmailToken | null>;
  abstract delete(tokenHash: string): Promise<void>;
}

import { type User } from './auth.entity';

export abstract class UsersRepository {
  abstract create(email: string, passwordHash: string): Promise<User | null>;
  abstract findByEmail(email: string): Promise<User | null>;
  abstract markConfirmed(userId: number, at: Date): Promise<void>;
  abstract delete(userId: number): Promise<void>;
}

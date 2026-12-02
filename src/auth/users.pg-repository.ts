import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { type User } from './auth.entity';
import { UsersRepository } from './users.repository';

const UNIQUE_VIOLATION = 'P2002';

const USER_FIELDS = {
  id: true,
  email: true,
  passwordHash: true,
  confirmedAt: true,
} satisfies Prisma.UserSelect;

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === UNIQUE_VIOLATION
  );
}

@Injectable()
export class PgUsersRepository extends UsersRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(email: string, passwordHash: string): Promise<User | null> {
    try {
      return await this.prisma.user.create({
        data: { email, passwordHash },
        select: USER_FIELDS,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return null;
      }
      throw error;
    }
  }

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { email },
      select: USER_FIELDS,
    });
  }

  async markConfirmed(userId: number, at: Date): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId },
      data: { confirmedAt: at },
    });
  }

  async delete(userId: number): Promise<void> {
    await this.prisma.user.deleteMany({ where: { id: userId } });
  }
}

import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { type Session } from './auth.entity';
import { SessionsRepository } from './sessions.repository';

const SESSION_FIELDS = {
  tokenHash: true,
  userId: true,
  expiresAt: true,
} satisfies Prisma.SessionSelect;

@Injectable()
export class PgSessionsRepository extends SessionsRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(
    tokenHash: string,
    userId: number,
    expiresAt: Date,
  ): Promise<void> {
    await this.prisma.session.create({
      data: { tokenHash, userId, expiresAt },
    });
  }

  findValid(tokenHash: string, now: Date): Promise<Session | null> {
    return this.prisma.session.findFirst({
      where: { tokenHash, expiresAt: { gt: now } },
      select: SESSION_FIELDS,
    });
  }

  async delete(tokenHash: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { tokenHash } });
  }
}

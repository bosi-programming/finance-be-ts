import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { type EmailToken } from './auth.entity';
import { EmailTokensRepository } from './email-tokens.repository';

const EMAIL_TOKEN_FIELDS = {
  tokenHash: true,
  userId: true,
  expiresAt: true,
} satisfies Prisma.EmailTokenSelect;

@Injectable()
export class PgEmailTokensRepository extends EmailTokensRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(
    tokenHash: string,
    userId: number,
    expiresAt: Date,
  ): Promise<void> {
    await this.prisma.emailToken.create({
      data: { tokenHash, userId, expiresAt },
    });
  }

  findValid(tokenHash: string, now: Date): Promise<EmailToken | null> {
    return this.prisma.emailToken.findFirst({
      where: { tokenHash, expiresAt: { gt: now } },
      select: EMAIL_TOKEN_FIELDS,
    });
  }

  async delete(tokenHash: string): Promise<void> {
    await this.prisma.emailToken.deleteMany({ where: { tokenHash } });
  }
}

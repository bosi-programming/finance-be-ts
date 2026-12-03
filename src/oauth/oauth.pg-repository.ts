import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { OAuthRepository } from './oauth.repository';
import type { Client, Code, Token } from './oauth.entity';

@Injectable()
export class PgOAuthRepository extends OAuthRepository {
  constructor(private readonly db: PrismaService) {
    super();
  }
  async register(data: Client) {
    await this.db.oAuthClient.create({ data });
  }
  client(id: string) {
    return this.db.oAuthClient.findUnique({ where: { id } });
  }
  async saveCode(data: Code) {
    await this.db.oAuthCode.create({ data });
  }
  async takeCode(codeHash: string) {
    try {
      return await this.db.oAuthCode.delete({ where: { codeHash } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        return null;
      throw error;
    }
  }
  async saveToken(data: Token) {
    await this.db.oAuthToken.create({ data });
  }
  async tokenUser(tokenHash: string, resource: string) {
    const token = await this.db.oAuthToken.findUnique({
      where: { tokenHash, resource, expiresAt: { gt: new Date() } },
      select: { userId: true },
    });
    return token?.userId ?? null;
  }
}

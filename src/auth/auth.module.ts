import { Module } from '@nestjs/common';
import { EmailTokensRepository } from './email-tokens.repository';
import { PgEmailTokensRepository } from './email-tokens.pg-repository';
import { SessionsRepository } from './sessions.repository';
import { PgSessionsRepository } from './sessions.pg-repository';
import { UsersRepository } from './users.repository';
import { PgUsersRepository } from './users.pg-repository';

@Module({
  providers: [
    { provide: UsersRepository, useClass: PgUsersRepository },
    { provide: SessionsRepository, useClass: PgSessionsRepository },
    { provide: EmailTokensRepository, useClass: PgEmailTokensRepository },
  ],
})
export class AuthModule {}

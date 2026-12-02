import { Module } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { AuthGuard } from '../common/auth.guard';
import { SessionVerifier } from '../common/session-verifier';
import { EmailModule } from '../email/email.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EmailTokensRepository } from './email-tokens.repository';
import { PgEmailTokensRepository } from './email-tokens.pg-repository';
import { SessionsRepository } from './sessions.repository';
import { PgSessionsRepository } from './sessions.pg-repository';
import { UsersRepository } from './users.repository';
import { PgUsersRepository } from './users.pg-repository';

@Module({
  imports: [EmailModule],
  controllers: [AuthController],
  providers: [
    Reflector,
    { provide: UsersRepository, useClass: PgUsersRepository },
    { provide: SessionsRepository, useClass: PgSessionsRepository },
    { provide: EmailTokensRepository, useClass: PgEmailTokensRepository },
    AuthService,
    { provide: SessionVerifier, useExisting: AuthService },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AuthModule {}

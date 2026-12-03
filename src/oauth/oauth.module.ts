import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AccessTokenVerifier } from '../common/mcp-resource';
import { OAuthController } from './oauth.controller';
import { AuthorizationService } from './authorization.service';
import { ClientsService } from './clients.service';
import { MetadataService } from './metadata.service';
import { TokensService } from './tokens.service';
import { OAuthRepository } from './oauth.repository';
import { PgOAuthRepository } from './oauth.pg-repository';
@Module({
  imports: [AuthModule],
  controllers: [OAuthController],
  providers: [
    MetadataService,
    ClientsService,
    AuthorizationService,
    TokensService,
    { provide: OAuthRepository, useClass: PgOAuthRepository },
    { provide: AccessTokenVerifier, useExisting: TokensService },
  ],
  exports: [AccessTokenVerifier],
})
export class OAuthModule {}

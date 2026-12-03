import { APP_GUARD } from '@nestjs/core';
import { OAuthModule } from './oauth/oauth.module';
import { AuthGuard } from './common/auth.guard';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AllocationsModule } from './allocations/allocations.module';
import { AppStateModule } from './app-state/app-state.module';
import { AuthModule } from './auth/auth.module';
import { validateEnv } from './common/env';
import { ErrorReportingModule } from './common/error-reporting.module';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { McpModule } from './mcp/mcp.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DatabaseModule,
    HealthModule,
    AuthModule,
    AppStateModule,
    AllocationsModule,
    McpModule,
    OAuthModule,
    ErrorReportingModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}

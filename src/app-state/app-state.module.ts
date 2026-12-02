import { Module } from '@nestjs/common';
import { AppStateController } from './app-state.controller';
import { AppStateRepository } from './app-state.repository';
import { PgAppStateRepository } from './app-state.pg-repository';
import { AppStateService } from './app-state.service';
import { AppStateTools } from './app-state.tools';

@Module({
  controllers: [AppStateController, AppStateTools],
  providers: [
    { provide: AppStateRepository, useClass: PgAppStateRepository },
    AppStateService,
  ],
  exports: [AppStateService],
})
export class AppStateModule {}

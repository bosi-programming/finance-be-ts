import { Module } from '@nestjs/common';
import { AppStateController } from './app-state.controller';
import { AppStateRepository } from './app-state.repository';
import { PgAppStateRepository } from './app-state.pg-repository';
import { AppStateService } from './app-state.service';

@Module({
  controllers: [AppStateController],
  providers: [
    { provide: AppStateRepository, useClass: PgAppStateRepository },
    AppStateService,
  ],
  exports: [AppStateService],
})
export class AppStateModule {}

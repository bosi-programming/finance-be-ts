import { Module } from '@nestjs/common';
import { AppStateModule } from '../app-state/app-state.module';
import { AllocationsController } from './allocations.controller';
import { AllocationsService } from './allocations.service';
import { AllocationsTools } from './allocations.tools';

@Module({
  imports: [AppStateModule],
  controllers: [AllocationsController, AllocationsTools],
  providers: [AllocationsService],
  exports: [AllocationsService],
})
export class AllocationsModule {}

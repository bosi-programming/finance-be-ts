import { Injectable } from '@nestjs/common';
import { AppStateService } from '../app-state/app-state.service';
import { allocateBudgets } from '../budgets/allocation/allocate-budgets';
import {
  type AllocationOutcome,
  type AllocationRequest,
} from './allocations.entity';

@Injectable()
export class AllocationsService {
  constructor(private readonly appStateService: AppStateService) {}

  allocate(request: AllocationRequest): AllocationOutcome {
    return allocateBudgets(request.salary, request.budgets);
  }

  async allocateStored(userId: number): Promise<AllocationOutcome> {
    const { state } = await this.appStateService.load(userId);
    return this.allocate(state);
  }
}

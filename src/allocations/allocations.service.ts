import { Injectable } from '@nestjs/common';
import { allocateBudgets } from '../budgets/allocation/allocate-budgets';
import {
  type AllocationOutcome,
  type AllocationRequest,
} from './allocations.entity';

@Injectable()
export class AllocationsService {
  allocate(request: AllocationRequest): AllocationOutcome {
    return allocateBudgets(request.salary, request.budgets);
  }
}

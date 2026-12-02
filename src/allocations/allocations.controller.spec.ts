import { Test } from '@nestjs/testing';
import { AllocationsController } from './allocations.controller';
import { AllocationsService } from './allocations.service';
import type { AllocateDto } from './dto/allocate.dto';

describe('AllocationsController', () => {
  it('allocate passes the body to the service and returns its result', async () => {
    const marker = { marker: true };
    const allocate = jest.fn().mockReturnValue(marker);
    const moduleRef = await Test.createTestingModule({
      controllers: [AllocationsController],
      providers: [{ provide: AllocationsService, useValue: { allocate } }],
    }).compile();
    const controller = moduleRef.get(AllocationsController);
    const body = {
      salary: 1000,
      budgets: [
        { id: 'a', name: 'Rent', type: 'fixed', value: 500, category: 'Home' },
      ],
    } as AllocateDto;

    const result = controller.allocate(body);

    expect(result).toBe(marker);
    expect(allocate).toHaveBeenCalledTimes(1);
    expect(allocate).toHaveBeenCalledWith(body);
  });
});

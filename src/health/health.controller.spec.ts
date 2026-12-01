import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  it('getHealth returns the service result', async () => {
    const marker = { status: 'ok' as const };
    const check = jest.fn().mockReturnValue(marker);
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: HealthService, useValue: { check } }],
    }).compile();
    const controller = moduleRef.get(HealthController);

    const result = controller.getHealth();

    expect(result).toBe(marker);
    expect(check).toHaveBeenCalledTimes(1);
  });
});

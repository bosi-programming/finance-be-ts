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

  it('failForSentryTest calls the service once', async () => {
    const failForSentryTest = jest.fn().mockImplementation(() => {
      throw new Error('Sentry test error 1');
    });
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: HealthService, useValue: { failForSentryTest } }],
    }).compile();
    const controller = moduleRef.get(HealthController);

    expect(() => controller.failForSentryTest()).toThrow('Sentry test error 1');
    expect(failForSentryTest).toHaveBeenCalledTimes(1);
  });
});

import { HealthService } from './health.service';

describe('HealthService', () => {
  it('check returns status ok', () => {
    const service = new HealthService();

    expect(service.check()).toEqual({ status: 'ok' });
  });

  it('failForSentryTest throws a Sentry test error with a timestamp', () => {
    const service = new HealthService();

    expect(() => service.failForSentryTest()).toThrow(
      /^Sentry test error \d+$/,
    );
  });
});

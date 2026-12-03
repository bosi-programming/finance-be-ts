import { Injectable } from '@nestjs/common';
import { HealthResponseDto } from './dto/health-response.dto';

@Injectable()
export class HealthService {
  check(): HealthResponseDto {
    return { status: 'ok' };
  }

  failForSentryTest(): never {
    throw new Error(`Sentry test error ${Date.now()}`);
  }
}

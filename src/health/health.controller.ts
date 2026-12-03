import { Controller, Get } from '@nestjs/common';
import { Public } from '../common/public.decorator';
import { HealthResponseDto } from './dto/health-response.dto';
import { HealthService } from './health.service';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  getHealth(): HealthResponseDto {
    return this.healthService.check();
  }

  @Get('sentry-test-error')
  failForSentryTest(): never {
    return this.healthService.failForSentryTest();
  }
}

import {
  type ArgumentMetadata,
  BadRequestException,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { type CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { ConfigService } from '@nestjs/config';
import { type Env } from './env';

const TOO_DEEP_MESSAGE = 'Request body is nested too deeply';

class DepthSafeValidationPipe extends ValidationPipe {
  override async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<unknown> {
    try {
      return await super.transform(value, metadata);
    } catch (error) {
      if (error instanceof RangeError) {
        throw new BadRequestException(TOO_DEEP_MESSAGE);
      }
      throw error;
    }
  }
}

export function createValidationPipe(): ValidationPipe {
  return new DepthSafeValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
}

export function createCorsOptions(origin: string): CorsOptions {
  return {
    origin: [origin],
    methods: ['GET', 'POST', 'PUT'],
    allowedHeaders: ['authorization', 'content-type'],
  };
}

export function configureApp<T extends INestApplication>(app: T): T {
  app.useGlobalPipes(createValidationPipe());
  const origin = app
    .get<ConfigService<Env, true>>(ConfigService)
    .get('CORS_ORIGIN', { infer: true });
  app.enableCors(createCorsOptions(origin));
  return app;
}

import {
  type ArgumentMetadata,
  BadRequestException,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';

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

export function configureApp<T extends INestApplication>(app: T): T {
  app.useGlobalPipes(createValidationPipe());
  return app;
}

import { type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './common/configure-app';
import { type Env } from './common/env';

export async function bootstrap(): Promise<INestApplication> {
  const app = configureApp(await NestFactory.create(AppModule));
  app.enableShutdownHooks();
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  await app.listen(config.get('PORT', { infer: true }));
  return app;
}

if (require.main === module) {
  void bootstrap();
}

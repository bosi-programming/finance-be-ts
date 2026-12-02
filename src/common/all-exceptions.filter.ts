import {
  type ArgumentsHost,
  Catch,
  HttpException,
  Logger,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { SentryExceptionCaptured } from '@sentry/nestjs';

const LOG_CONTEXT = 'AllExceptionsFilter';
const FIRST_SERVER_ERROR_STATUS = 500;

@Catch()
export class AllExceptionsFilter extends BaseExceptionFilter {
  @SentryExceptionCaptured()
  catch(exception: unknown, host: ArgumentsHost): void {
    this.logOnce(exception);
    super.catch(exception, host);
  }

  private logOnce(exception: unknown): void {
    if (!(exception instanceof HttpException)) {
      return;
    }
    if (exception.getStatus() < FIRST_SERVER_ERROR_STATUS) {
      Logger.warn(exception.message, LOG_CONTEXT);
      return;
    }
    Logger.error(exception.message, exception.stack, LOG_CONTEXT);
  }
}

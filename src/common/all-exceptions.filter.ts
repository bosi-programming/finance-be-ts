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

function isClientError(exception: unknown): boolean {
  return (
    exception instanceof HttpException &&
    exception.getStatus() < FIRST_SERVER_ERROR_STATUS
  );
}

@Catch()
export class AllExceptionsFilter extends BaseExceptionFilter {
  @SentryExceptionCaptured()
  catch(exception: unknown, host: ArgumentsHost): void {
    this.logOnce(exception);
    super.catch(exception, host);
  }

  private logOnce(exception: unknown): void {
    const isError = exception instanceof Error;
    const text = isError ? exception.message : String(exception);
    if (isClientError(exception)) {
      Logger.warn(text, LOG_CONTEXT);
      return;
    }
    Logger.error(text, isError ? exception.stack : undefined, LOG_CONTEXT);
  }
}

import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  ForbiddenException,
  HttpException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { SentryExceptionCaptured } from '@sentry/nestjs';
import { DomainError, type DomainErrorKind } from './domain-error';

const LOG_CONTEXT = 'AllExceptionsFilter';
const FIRST_SERVER_ERROR_STATUS = 500;

const HTTP_EXCEPTION_BY_KIND: Readonly<
  Record<DomainErrorKind, new (message: string) => HttpException>
> = {
  'bad-request': BadRequestException,
  unauthorized: UnauthorizedException,
  forbidden: ForbiddenException,
  conflict: ConflictException,
  'not-found': NotFoundException,
};

function toHttpException(exception: unknown): unknown {
  if (!(exception instanceof DomainError)) {
    return exception;
  }
  return new HTTP_EXCEPTION_BY_KIND[exception.kind](exception.message);
}

@Catch()
export class AllExceptionsFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    this.report(toHttpException(exception), host);
  }

  @SentryExceptionCaptured()
  private report(exception: unknown, host: ArgumentsHost): void {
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

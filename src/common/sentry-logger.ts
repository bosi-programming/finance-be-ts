import { ConsoleLogger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';

type LogAttributes = Record<string, string>;

const MIN_PARAMS_WITH_STACK = 2;

function toText(message: unknown): string {
  if (typeof message === 'string') {
    return message;
  }
  if (message instanceof Error) {
    return message.message;
  }
  return JSON.stringify(message);
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export class SentryLogger extends ConsoleLogger {
  log(message: unknown, ...optionalParams: unknown[]): void {
    super.log(message, ...optionalParams);
    Sentry.logger.info(toText(message), this.attributes(optionalParams));
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    super.error(message, ...optionalParams);
    Sentry.logger.error(toText(message), this.errorAttributes(optionalParams));
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    super.warn(message, ...optionalParams);
    Sentry.logger.warn(toText(message), this.attributes(optionalParams));
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    super.debug(message, ...optionalParams);
    Sentry.logger.debug(toText(message), this.attributes(optionalParams));
  }

  verbose(message: unknown, ...optionalParams: unknown[]): void {
    super.verbose(message, ...optionalParams);
    Sentry.logger.trace(toText(message), this.attributes(optionalParams));
  }

  fatal(message: unknown, ...optionalParams: unknown[]): void {
    super.fatal(message, ...optionalParams);
    Sentry.logger.fatal(toText(message), this.attributes(optionalParams));
  }

  private attributes(optionalParams: unknown[]): LogAttributes {
    return this.withContext({}, asString(optionalParams.at(-1)));
  }

  private errorAttributes(optionalParams: unknown[]): LogAttributes {
    if (optionalParams.length < MIN_PARAMS_WITH_STACK) {
      return this.withContext({}, asString(optionalParams[0]));
    }
    const stack = asString(optionalParams[0]);
    const base: LogAttributes = stack === undefined ? {} : { stack };
    return this.withContext(base, asString(optionalParams.at(-1)));
  }

  private withContext(
    base: LogAttributes,
    context: string | undefined,
  ): LogAttributes {
    const resolved = context ?? this.context;
    return resolved === undefined ? base : { context: resolved, ...base };
  }
}

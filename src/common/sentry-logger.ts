import { ConsoleLogger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';

type LogAttributes = Record<string, string>;

const MIN_PARAMS_WITH_STACK = 2;
const NEST_STACK_FORMAT = /^(.)+\n\s+at .+:\d+:\d+/;

function toJson(message: unknown): string | undefined {
  try {
    return JSON.stringify(message);
  } catch {
    return undefined;
  }
}

function toText(message: unknown): string {
  if (typeof message === 'string') {
    return message;
  }
  if (message instanceof Error) {
    return message.message;
  }
  return toJson(message) ?? String(message);
}

function errorStack(message: unknown): string | undefined {
  return message instanceof Error ? message.stack : undefined;
}

function stackAttribute(stack: string | undefined): LogAttributes {
  return stack === undefined ? {} : { stack };
}

function isStack(value: string | undefined): boolean {
  return value !== undefined && NEST_STACK_FORMAT.test(value);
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
    Sentry.logger.error(
      toText(message),
      this.errorAttributes(message, optionalParams),
    );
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

  private errorAttributes(
    message: unknown,
    optionalParams: unknown[],
  ): LogAttributes {
    const first = asString(optionalParams[0]);
    const onlyParam = optionalParams.length < MIN_PARAMS_WITH_STACK;
    if (onlyParam && !isStack(first)) {
      return this.withContext(stackAttribute(errorStack(message)), first);
    }
    const context = onlyParam ? undefined : asString(optionalParams.at(-1));
    return this.withContext(
      stackAttribute(first ?? errorStack(message)),
      context,
    );
  }

  private withContext(
    base: LogAttributes,
    context: string | undefined,
  ): LogAttributes {
    const resolved = context ?? this.context;
    return resolved === undefined ? base : { context: resolved, ...base };
  }
}

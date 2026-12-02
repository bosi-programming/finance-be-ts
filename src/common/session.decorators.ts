import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { type Request } from 'express';

export interface AuthenticatedRequest extends Request {
  userId: number;
  sessionToken: string;
}

function readRequest(context: ExecutionContext): AuthenticatedRequest {
  return context.switchToHttp().getRequest<AuthenticatedRequest>();
}

export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): number =>
    readRequest(context).userId,
);

export const SessionToken = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string =>
    readRequest(context).sessionToken,
);

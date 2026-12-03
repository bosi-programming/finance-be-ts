import type { Response } from 'express';
import { MCP_RESOURCE, AccessTokenVerifier } from './mcp-resource';
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from './public.decorator';
import { type AuthenticatedRequest } from './session.decorators';
import { SessionVerifier } from './session-verifier';

const BEARER_PREFIX = 'Bearer ';
const UNAUTHORIZED = 'Unauthorized';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: SessionVerifier,
    private readonly accessTokens: AccessTokenVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.isPublic(context)) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const isMcp = this.reflector.get<boolean>(MCP_RESOURCE, context.getClass());
    const header = request.headers.authorization;
    const token = header?.startsWith(BEARER_PREFIX)
      ? header.slice(BEARER_PREFIX.length)
      : '';
    const verifier = isMcp ? this.accessTokens : this.verifier;
    const userId = token ? await verifier.verify(token) : null;
    if (userId === null) {
      if (isMcp)
        context
          .switchToHttp()
          .getResponse<Response>()
          .setHeader('WWW-Authenticate', this.accessTokens.challenge());
      throw new UnauthorizedException(UNAUTHORIZED);
    }
    request.userId = userId;
    request.sessionToken = token;
    return true;
  }

  private isPublic(context: ExecutionContext): boolean {
    return (
      this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) === true
    );
  }
}

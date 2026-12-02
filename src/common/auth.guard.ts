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

function readBearerToken(header: string | undefined): string {
  if (!header?.startsWith(BEARER_PREFIX)) {
    throw new UnauthorizedException(UNAUTHORIZED);
  }
  const token = header.slice(BEARER_PREFIX.length);
  if (token === '') {
    throw new UnauthorizedException(UNAUTHORIZED);
  }
  return token;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: SessionVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.isPublic(context)) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = readBearerToken(request.headers.authorization);
    const userId = await this.verifier.verify(token);
    if (userId === null) {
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

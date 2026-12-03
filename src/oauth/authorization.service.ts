import type { Credentials } from './oauth.entity';
import { Injectable } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { OAuthRepository } from './oauth.repository';
import { MetadataService } from './metadata.service';
import { TokensService } from './tokens.service';
import type { Authorization, Page } from './oauth.entity';

function hasPkce(p: Authorization) {
  return (
    p.code_challenge_method === 'S256' &&
    /^[A-Za-z0-9_-]{43}$/.test(p.code_challenge ?? '')
  );
}

function parameterError(p: Authorization, resource: string) {
  if (p.resource !== resource) return 'invalid_target';
  if (p.response_type !== 'code') return 'unsupported_response_type';
  if (!p.state || !hasPkce(p)) return 'invalid_request';
  if (p.scope !== undefined && p.scope !== 'mcp') return 'invalid_scope';
  return null;
}
function redirect(uri: string, params: Record<string, string>): Page {
  const url = new URL(uri);
  for (const [key, value] of Object.entries(params))
    url.searchParams.set(key, value);
  return { kind: 'redirect', url: url.href };
}
@Injectable()
export class AuthorizationService {
  constructor(
    private readonly repo: OAuthRepository,
    private readonly metadata: MetadataService,
    private readonly auth: AuthService,
    private readonly tokens: TokensService,
  ) {}
  async authorize(params: Authorization): Promise<Page> {
    const client = await this.repo.client(params.client_id ?? '');
    const uri = params.redirect_uri;
    if (!client || !uri || !client.redirectUris.includes(uri))
      return { kind: 'invalid' };
    const error = parameterError(params, this.metadata.resource);
    if (error)
      return redirect(uri, {
        error,
        ...(params.state ? { state: params.state } : {}),
      });
    return { kind: 'login', client, params, retry: false };
  }
  async login(
    input: Credentials & Authorization,
    origin?: string,
  ): Promise<Page> {
    if (origin !== undefined && origin !== new URL(this.metadata.issuer).origin)
      return { kind: 'invalid' };
    const { email, password, ...params } = input;
    const page = await this.authorize(params);
    if (page.kind !== 'login') return page;
    const userId = await this.auth.checkCredentials(email, password);
    if (typeof userId !== 'number') return { ...page, retry: true };
    const code = await this.tokens.issueCode({
      userId,
      clientId: page.client.id,
      redirectUri: params.redirect_uri!,
      challenge: params.code_challenge!,
      resource: this.metadata.resource,
    });
    return redirect(params.redirect_uri!, { code, state: params.state! });
  }
}

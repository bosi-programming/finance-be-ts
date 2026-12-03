import type { TokenExchange } from './oauth.entity';
import { Injectable } from '@nestjs/common';
import { randomBytes, createHash } from 'node:crypto';
import { AccessTokenVerifier } from '../common/mcp-resource';
import { OAuthRepository } from './oauth.repository';
import { MetadataService } from './metadata.service';
import { OAuthError } from './oauth.errors';
import type { Code } from './oauth.entity';
const TOKEN_SECONDS = 30 * 24 * 3600;
const CODE_MS = 10 * 60 * 1000;
function secret() {
  return randomBytes(32).toString('base64url');
}
function digest(text: string) {
  return createHash('sha256').update(text);
}
function matches(code: Code, input: TokenExchange) {
  return (
    code.expiresAt.getTime() > Date.now() &&
    code.clientId === input.client_id &&
    code.redirectUri === input.redirect_uri &&
    code.resource === input.resource &&
    /^[A-Za-z0-9._~-]{43,128}$/.test(input.code_verifier) &&
    digest(input.code_verifier).digest('base64url') === code.challenge
  );
}
@Injectable()
export class TokensService implements AccessTokenVerifier {
  constructor(
    private readonly repo: OAuthRepository,
    private readonly metadata: MetadataService,
  ) {}
  async issueCode(grant: Omit<Code, 'codeHash' | 'expiresAt'>) {
    const code = secret();
    await this.repo.saveCode({
      ...grant,
      codeHash: digest(code).digest('hex'),
      expiresAt: new Date(Date.now() + CODE_MS),
    });
    return code;
  }
  async exchange(input: TokenExchange) {
    if (input.grant_type !== 'authorization_code')
      throw new OAuthError('unsupported_grant_type');
    const code = await this.repo.takeCode(digest(input.code).digest('hex'));
    if (!(await this.repo.client(input.client_id)))
      throw new OAuthError('invalid_client');
    if (input.resource !== this.metadata.resource)
      throw new OAuthError('invalid_target');
    if (!code || !matches(code, input)) throw new OAuthError('invalid_grant');
    const token = secret();
    await this.repo.saveToken({
      clientId: code.clientId,
      userId: code.userId,
      resource: code.resource,
      tokenHash: digest(token).digest('hex'),
      expiresAt: new Date(Date.now() + TOKEN_SECONDS * 1000),
    });
    return {
      access_token: token,
      token_type: 'Bearer',
      expires_in: TOKEN_SECONDS,
      scope: 'mcp',
    };
  }
  verify(token: string) {
    return this.repo.tokenUser(
      digest(token).digest('hex'),
      this.metadata.resource,
    );
  }
  challenge() {
    return `Bearer resource_metadata="${this.metadata.issuer}/.well-known/oauth-protected-resource/mcp"`;
  }
}

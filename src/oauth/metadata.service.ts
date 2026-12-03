import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../common/env';

@Injectable()
export class MetadataService {
  readonly issuer: string;
  readonly resource: string;
  constructor(config: ConfigService<Env, true>) {
    this.issuer = config.get('PUBLIC_URL', { infer: true });
    this.resource = `${this.issuer}/mcp`;
  }
  protectedResource() {
    return {
      resource: this.resource,
      authorization_servers: [this.issuer],
      scopes_supported: ['mcp'],
      bearer_methods_supported: ['header'],
    };
  }
  server() {
    return {
      issuer: this.issuer,
      authorization_endpoint: `${this.issuer}/oauth/authorize`,
      registration_endpoint: `${this.issuer}/oauth/register`,
      token_endpoint: `${this.issuer}/oauth/token`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: ['mcp'],
    };
  }
}

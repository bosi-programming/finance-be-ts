import type { Registration } from './oauth.entity';
import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { OAuthRepository } from './oauth.repository';
import { OAuthError } from './oauth.errors';

function validUri(value: string) {
  if (
    !/^https?:\/\//i.test(value) ||
    /[#\\\s]/.test(value) ||
    Array.from(value).some((char) => char.charCodeAt(0) < 32) ||
    !URL.canParse(value)
  )
    return false;
  const url = new URL(value);
  if (url.username || url.password) return false;
  return (
    url.protocol === 'https:' ||
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  );
}
@Injectable()
export class ClientsService {
  constructor(private readonly repo: OAuthRepository) {}
  async register(input: Registration) {
    if (!input.redirect_uris.length || !input.redirect_uris.every(validUri))
      throw new OAuthError('invalid_redirect_uri');
    const client = {
      id: randomUUID(),
      name: input.client_name ?? 'MCP client',
      redirectUris: input.redirect_uris,
    };
    await this.repo.register(client);
    return {
      client_id: client.id,
      client_name: client.name,
      redirect_uris: client.redirectUris,
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code'],
      response_types: ['code'],
      scope: 'mcp',
    };
  }
}

import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type { Client, Code, Token } from './oauth.entity';
import { OAuthRepository } from './oauth.repository';
import { TokensService } from './tokens.service';
import { MetadataService } from './metadata.service';

class MemoryRepository extends OAuthRepository {
  clients = new Map<string, Client>();
  codes = new Map<string, Code>();
  tokens = new Map<string, Token>();
  register(data: Client) {
    this.clients.set(data.id, data);
    return Promise.resolve();
  }
  client(id: string) {
    return Promise.resolve(this.clients.get(id) ?? null);
  }
  saveCode(data: Code) {
    this.codes.set(data.codeHash, data);
    return Promise.resolve();
  }
  takeCode(hash: string) {
    const code = this.codes.get(hash);
    this.codes.delete(hash);
    return Promise.resolve(code ?? null);
  }
  saveToken(data: Token) {
    this.tokens.set(data.tokenHash, data);
    return Promise.resolve();
  }
  tokenUser(hash: string, resource: string) {
    const token = this.tokens.get(hash);
    return Promise.resolve(
      token?.resource === resource && token.expiresAt > new Date()
        ? token.userId
        : null,
    );
  }
}

// RFC 7636 Appendix B, independent of the code that produces the test challenge in e2e.
const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const challenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
const clientId = 'client';
const redirectUri = 'https://client.example/cb';
const issuer = 'https://finance.example';
const resource = `${issuer}/mcp`;
const grant = { clientId, userId: 2, resource, redirectUri, challenge };
const tokenInput = {
  grant_type: 'authorization_code',
  client_id: clientId,
  resource,
  redirect_uri: redirectUri,
  code_verifier: verifier,
};
const hash = (value: string) =>
  createHash('sha256').update(value).digest('hex');

describe('TokensService', () => {
  let repo: MemoryRepository, service: TokensService;
  beforeEach(async () => {
    jest.useFakeTimers({ now: Date.UTC(2026, 0, 1) });
    repo = new MemoryRepository();
    await repo.register({
      id: clientId,
      name: 'Client',
      redirectUris: [redirectUri],
    });
    service = new TokensService(
      repo,
      new MetadataService(new ConfigService({ PUBLIC_URL: issuer })),
    );
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  it('exchanges the RFC verifier, storing only hashes with their user, audience and lifetime', async () => {
    const code = await service.issueCode(grant);
    expect([...repo.codes.values()]).toEqual([
      {
        ...grant,
        codeHash: hash(code),
        expiresAt: new Date(Date.now() + 600000),
      },
    ]);
    const { access_token } = await service.exchange({ ...tokenInput, code });
    expect([...repo.tokens.values()]).toEqual([
      {
        userId: 2,
        clientId,
        resource,
        tokenHash: hash(access_token),
        expiresAt: new Date(Date.now() + 2592000000),
      },
    ]);
    expect(repo.codes.size).toBe(0);
    await expect(service.verify(access_token)).resolves.toBe(2);
  });
  it('does not accept a code at the expiry boundary', async () => {
    const code = await service.issueCode(grant);
    jest.advanceTimersByTime(600000);
    await expect(
      service.exchange({ ...tokenInput, code }),
    ).rejects.toMatchObject({ code: 'invalid_grant' });
    expect(repo.codes.size).toBe(0);
    expect(repo.tokens.size).toBe(0);
  });
});

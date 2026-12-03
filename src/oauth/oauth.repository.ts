import type { Client, Code, Token } from './oauth.entity';

export abstract class OAuthRepository {
  abstract register(client: Client): Promise<void>;
  abstract client(id: string): Promise<Client | null>;
  abstract saveCode(code: Code): Promise<void>;
  abstract takeCode(hash: string): Promise<Code | null>;
  abstract saveToken(token: Token): Promise<void>;
  abstract tokenUser(hash: string, resource: string): Promise<number | null>;
}

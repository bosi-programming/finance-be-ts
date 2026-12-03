export interface Client {
  id: string;
  name: string;
  redirectUris: string[];
}

interface Grant {
  clientId: string;
  userId: number;
  resource: string;
  expiresAt: Date;
}

export interface Code extends Grant {
  codeHash: string;
  redirectUri: string;
  challenge: string;
}

export interface Token extends Grant {
  tokenHash: string;
}

export interface Authorization {
  client_id?: string;
  redirect_uri?: string;
  response_type?: string;
  state?: string;
  resource?: string;
  code_challenge?: string;
  code_challenge_method?: string;
  scope?: string;
}

export type Page =
  | { kind: 'invalid' }
  | { kind: 'redirect'; url: string }
  | { kind: 'login'; client: Client; params: Authorization; retry: boolean };

export interface Registration {
  client_name?: string;
  redirect_uris: string[];
}
export interface Credentials {
  email: string;
  password: string;
}
export interface TokenExchange {
  client_id: string;
  grant_type: string;
  code: string;
  redirect_uri: string;
  resource: string;
  code_verifier: string;
}

import { DomainError } from '../common/domain-error';
export class OAuthError extends DomainError {
  constructor(readonly code: string) {
    super('bad-request', code);
  }
}

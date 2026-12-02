import { DomainError } from '../common/domain-error';

export class EmailTakenError extends DomainError {
  constructor() {
    super('conflict', 'Email is already registered');
  }
}

export class InvalidConfirmTokenError extends DomainError {
  constructor() {
    super('bad-request', 'Confirmation link is invalid or expired');
  }
}

export class InvalidCredentialsError extends DomainError {
  constructor() {
    super('unauthorized', 'Email or password is wrong');
  }
}

export class EmailNotConfirmedError extends DomainError {
  constructor() {
    super('forbidden', 'Email is not confirmed');
  }
}

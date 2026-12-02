import { DomainError } from '../common/domain-error';

export class AppStateNotFoundError extends DomainError {
  constructor() {
    super('not-found', 'App state not found');
  }
}

export class DuplicateBudgetIdError extends DomainError {
  constructor(id: string) {
    super('bad-request', `Budget id ${id} is used more than once`);
  }
}

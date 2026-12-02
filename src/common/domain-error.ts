export type DomainErrorKind =
  'bad-request' | 'unauthorized' | 'forbidden' | 'conflict' | 'not-found';

export class DomainError extends Error {
  constructor(
    readonly kind: DomainErrorKind,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

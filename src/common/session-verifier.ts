export abstract class SessionVerifier {
  abstract verify(token: string): Promise<number | null>;
}

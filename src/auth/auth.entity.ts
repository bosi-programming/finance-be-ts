export interface User {
  id: number;
  email: string;
  passwordHash: string;
  confirmedAt: Date | null;
}

export interface Session {
  tokenHash: string;
  userId: number;
  expiresAt: Date;
}

export interface EmailToken {
  tokenHash: string;
  userId: number;
  expiresAt: Date;
}

export interface CurrentUser {
  userId: number;
}

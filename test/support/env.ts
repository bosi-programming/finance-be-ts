export function restoreDatabaseUrl(value: string | undefined): void {
  if (value === undefined) {
    delete process.env.DATABASE_URL;
    return;
  }
  process.env.DATABASE_URL = value;
}

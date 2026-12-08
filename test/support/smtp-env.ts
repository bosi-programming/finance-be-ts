const defaults: Record<string, string> = {
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  SMTP_SECURITY: 'none',
  SMTP_FROM: 'Finance <finance@localhost>',
  PUBLIC_URL: 'http://localhost:3000',
  CORS_ORIGIN: 'http://localhost:5173',
};

for (const [key, value] of Object.entries(defaults)) {
  if (process.env[key] === undefined) {
    process.env[key] = value;
  }
}

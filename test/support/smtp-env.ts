const defaults: Record<string, string> = {
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  SMTP_SECURITY: 'none',
  SMTP_FROM: 'Finance <finance@localhost>',
};

for (const [key, value] of Object.entries(defaults)) {
  if (process.env[key] === undefined) {
    process.env[key] = value;
  }
}

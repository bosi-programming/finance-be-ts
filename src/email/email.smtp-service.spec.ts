import { buildSmtpTransportOptions } from './email.smtp-service';

const server = { SMTP_HOST: 'smtp.example.com', SMTP_PORT: 465 };

describe('buildSmtpTransportOptions', () => {
  it('tls sets secure true, with no requireTLS or ignoreTLS', () => {
    expect(
      buildSmtpTransportOptions({ ...server, SMTP_SECURITY: 'tls' }),
    ).toStrictEqual({ host: 'smtp.example.com', port: 465, secure: true });
  });

  it('starttls sets secure false and requireTLS true', () => {
    expect(
      buildSmtpTransportOptions({ ...server, SMTP_SECURITY: 'starttls' }),
    ).toStrictEqual({
      host: 'smtp.example.com',
      port: 465,
      secure: false,
      requireTLS: true,
    });
  });

  it('none sets secure false and ignoreTLS true', () => {
    expect(
      buildSmtpTransportOptions({ ...server, SMTP_SECURITY: 'none' }),
    ).toStrictEqual({
      host: 'smtp.example.com',
      port: 465,
      secure: false,
      ignoreTLS: true,
    });
  });

  it('passes host and port through', () => {
    const options = buildSmtpTransportOptions({
      SMTP_HOST: 'localhost',
      SMTP_PORT: 1025,
      SMTP_SECURITY: 'none',
    });

    expect([options.host, options.port]).toEqual(['localhost', 1025]);
  });

  it('sets auth from SMTP_USERNAME and SMTP_PASSWORD', () => {
    const options = buildSmtpTransportOptions({
      ...server,
      SMTP_SECURITY: 'tls',
      SMTP_USERNAME: 'user',
      SMTP_PASSWORD: 'secret',
    });

    expect(options.auth).toStrictEqual({ user: 'user', pass: 'secret' });
  });

  it('has no auth key without a username', () => {
    const options = buildSmtpTransportOptions({
      ...server,
      SMTP_SECURITY: 'tls',
    });

    expect(options).not.toHaveProperty('auth');
  });
});

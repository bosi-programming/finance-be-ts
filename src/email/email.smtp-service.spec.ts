import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import {
  buildSmtpTransportOptions,
  SmtpEmailSender,
} from './email.smtp-service';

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

describe('SmtpEmailSender', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(['tls', 'starttls'] as const)(
    'builds the transport with the configured SMTP_SECURITY %s',
    (security) => {
      const createTransport = jest.spyOn(nodemailer, 'createTransport');
      const env = { ...server, SMTP_SECURITY: security };

      new SmtpEmailSender(
        new ConfigService({ ...env, SMTP_FROM: 'Finance <f@example.com>' }),
      );

      expect(createTransport).toHaveBeenCalledWith(
        buildSmtpTransportOptions(env),
      );
    },
  );
});

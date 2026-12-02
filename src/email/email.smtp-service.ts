import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';
import { type Env, type SmtpEnv, type SmtpSecurity } from '../common/env';
import { EmailSender } from './email.service';

type SmtpTransportEnv = Pick<
  SmtpEnv,
  | 'SMTP_HOST'
  | 'SMTP_PORT'
  | 'SMTP_SECURITY'
  | 'SMTP_USERNAME'
  | 'SMTP_PASSWORD'
>;

const SECURITY_OPTIONS: Record<SmtpSecurity, SMTPTransport.Options> = {
  tls: { secure: true },
  starttls: { secure: false, requireTLS: true },
  none: { secure: false, ignoreTLS: true },
};

export function buildSmtpTransportOptions(
  env: SmtpTransportEnv,
): SMTPTransport.Options {
  const options: SMTPTransport.Options = {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    ...SECURITY_OPTIONS[env.SMTP_SECURITY],
  };
  if (env.SMTP_USERNAME !== undefined) {
    options.auth = { user: env.SMTP_USERNAME, pass: env.SMTP_PASSWORD };
  }
  return options;
}

@Injectable()
export class SmtpEmailSender extends EmailSender {
  private readonly transporter: Transporter<SMTPTransport.SentMessageInfo>;
  private readonly from: string;

  constructor(config: ConfigService<Env, true>) {
    super();
    this.transporter = createTransport(
      buildSmtpTransportOptions({
        SMTP_HOST: config.get('SMTP_HOST', { infer: true }),
        SMTP_PORT: config.get('SMTP_PORT', { infer: true }),
        SMTP_SECURITY: config.get('SMTP_SECURITY', { infer: true }),
        SMTP_USERNAME: config.get('SMTP_USERNAME', { infer: true }),
        SMTP_PASSWORD: config.get('SMTP_PASSWORD', { infer: true }),
      }),
    );
    this.from = config.get('SMTP_FROM', { infer: true });
  }

  async send(to: string, subject: string, text: string): Promise<void> {
    await this.transporter.sendMail({ from: this.from, to, subject, text });
  }
}

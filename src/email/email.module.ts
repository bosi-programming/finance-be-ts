import { Module } from '@nestjs/common';
import { EmailSender } from './email.service';
import { SmtpEmailSender } from './email.smtp-service';

@Module({
  providers: [{ provide: EmailSender, useClass: SmtpEmailSender }],
  exports: [EmailSender],
})
export class EmailModule {}

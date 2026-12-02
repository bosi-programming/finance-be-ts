export abstract class EmailSender {
  abstract send(to: string, subject: string, text: string): Promise<void>;
}

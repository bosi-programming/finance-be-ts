import { GenericContainer, Wait } from 'testcontainers';

const smtpPort = 1025;
const apiPort = 8025;

export interface TestMailpit {
  host: string;
  smtpPort: number;
  apiUrl: string;
  stop(): Promise<void>;
}

export async function startMailpit(
  env: Record<string, string> = {},
): Promise<TestMailpit> {
  const container = await new GenericContainer('axllent/mailpit')
    .withExposedPorts(smtpPort, apiPort)
    .withEnvironment(env)
    .withWaitStrategy(Wait.forHttp('/readyz', apiPort))
    .start();
  const host = container.getHost();
  return {
    host,
    smtpPort: container.getMappedPort(smtpPort),
    apiUrl: `http://${host}:${container.getMappedPort(apiPort)}`,
    stop: async () => {
      await container.stop();
    },
  };
}

export interface MailpitAddress {
  Name: string;
  Address: string;
}

export interface MailpitMessage {
  From: MailpitAddress;
  To: MailpitAddress[];
  Subject: string;
  Text: string;
}

export interface MailpitList {
  total: number;
  messages: { ID: string }[];
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  return (await response.json()) as T;
}

export async function clearMessages(mailpit: TestMailpit): Promise<void> {
  await fetch(`${mailpit.apiUrl}/api/v1/messages`, { method: 'DELETE' });
}

export function listMessages(mailpit: TestMailpit): Promise<MailpitList> {
  return getJson<MailpitList>(`${mailpit.apiUrl}/api/v1/messages`);
}

export function readMessage(
  mailpit: TestMailpit,
  id: string,
): Promise<MailpitMessage> {
  return getJson<MailpitMessage>(`${mailpit.apiUrl}/api/v1/message/${id}`);
}

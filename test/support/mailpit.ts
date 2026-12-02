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

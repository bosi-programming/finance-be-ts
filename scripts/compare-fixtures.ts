import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

export interface CompareFixturesOptions {
  fixturesDir: string;
  financeDir: string;
}

export interface CompareFixturesResult {
  ok: boolean;
  problems: string[];
}

interface Fixture {
  file: string;
  source: string;
  input: unknown;
}

const SAMPLES_FOLDER = 'samples';
const SAMPLE_SOURCE_PREFIX = `${SAMPLES_FOLDER}/`;
const APP_STATE_SAMPLE = /^app-state-.*\.json$/;
const JSON_FILE = /\.json$/;

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8')) as unknown;
}

function readFixtures(fixturesDir: string): Fixture[] {
  return readdirSync(fixturesDir)
    .filter((file) => JSON_FILE.test(file))
    .map((file) => ({
      file,
      ...(readJson(join(fixturesDir, file)) as Omit<Fixture, 'file'>),
    }));
}

function isSampleSourced(fixture: Fixture): boolean {
  return (
    typeof fixture.source === 'string' &&
    fixture.source.startsWith(SAMPLE_SOURCE_PREFIX)
  );
}

function checkFixture(fixture: Fixture, financeDir: string): string[] {
  const samplePath = join(financeDir, fixture.source);
  if (!existsSync(samplePath)) {
    return [
      `${fixture.file}: sample ${fixture.source} not found in ${financeDir}`,
    ];
  }
  if (!isDeepStrictEqual(fixture.input, readJson(samplePath))) {
    return [`${fixture.file}: input differs from ${fixture.source}`];
  }
  return [];
}

function findSamplesWithoutFixture(
  samplesDir: string,
  fixtures: Fixture[],
): string[] {
  const sources = new Set(fixtures.map((fixture) => fixture.source));
  return readdirSync(samplesDir)
    .filter((file) => APP_STATE_SAMPLE.test(file))
    .filter((file) => !sources.has(`${SAMPLE_SOURCE_PREFIX}${file}`))
    .map(
      (file) =>
        `${file}: sample has no fixture with source ${SAMPLE_SOURCE_PREFIX}${file}`,
    );
}

export function compareFixtures({
  fixturesDir,
  financeDir,
}: CompareFixturesOptions): CompareFixturesResult {
  const samplesDir = join(financeDir, SAMPLES_FOLDER);
  if (!existsSync(samplesDir)) {
    return {
      ok: false,
      problems: [`Finance folder or its samples/ not found: ${financeDir}`],
    };
  }
  if (!existsSync(fixturesDir)) {
    return {
      ok: false,
      problems: [`Fixtures folder not found: ${fixturesDir}`],
    };
  }
  const fixtures = readFixtures(fixturesDir).filter(isSampleSourced);
  const problems = [
    ...fixtures.flatMap((fixture) => checkFixture(fixture, financeDir)),
    ...findSamplesWithoutFixture(samplesDir, fixtures),
  ];
  return { ok: problems.length === 0, problems };
}

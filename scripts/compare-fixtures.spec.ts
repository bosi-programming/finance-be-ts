import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareFixtures } from './compare-fixtures';

const SAMPLE = {
  version: 'v0',
  salary: 5000,
  budgets: [
    { id: '1', name: 'Rent', type: 'fixed', value: 2000, category: 'Housing' },
  ],
};

const EXPECTED = { salary: 5000 };

let root: string;
let financeDir: string;
let fixturesDir: string;

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function writeSample(file: string, value: unknown): void {
  writeJson(join(financeDir, 'samples', file), value);
}

function writeFixture(file: string, source: string, input: unknown): void {
  writeJson(join(fixturesDir, file), { source, input, expected: EXPECTED });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'compare-fixtures-'));
  financeDir = join(root, 'Finance');
  fixturesDir = join(root, 'fixtures');
  mkdirSync(join(financeDir, 'samples'), { recursive: true });
  mkdirSync(fixturesDir);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('compareFixtures', () => {
  it('matching inputs pass', () => {
    writeSample('app-state-valid.json', SAMPLE);
    writeFixture(
      'app-state-valid.json',
      'samples/app-state-valid.json',
      SAMPLE,
    );

    expect(compareFixtures({ fixturesDir, financeDir })).toEqual({
      ok: true,
      problems: [],
    });
  });

  it('changed number in input fails naming the fixture', () => {
    writeSample('app-state-valid.json', SAMPLE);
    writeFixture('app-state-copy.json', 'samples/app-state-valid.json', {
      ...SAMPLE,
      salary: 5001,
    });

    const result = compareFixtures({ fixturesDir, financeDir });

    expect(result.ok).toBe(false);
    expect(result.problems).toEqual(
      expect.arrayContaining([expect.stringContaining('app-state-copy.json')]),
    );
  });

  it('sample with no fixture fails naming the sample', () => {
    writeSample('app-state-valid.json', SAMPLE);
    writeSample('app-state-orphan.json', SAMPLE);
    writeFixture(
      'app-state-valid.json',
      'samples/app-state-valid.json',
      SAMPLE,
    );

    const result = compareFixtures({ fixturesDir, financeDir });

    expect(result.ok).toBe(false);
    expect(result.problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining('app-state-orphan.json'),
      ]),
    );
  });

  it('fixture whose sample is missing fails naming the fixture', () => {
    writeFixture('stale-fixture.json', 'samples/app-state-gone.json', SAMPLE);

    const result = compareFixtures({ fixturesDir, financeDir });

    expect(result.ok).toBe(false);
    expect(result.problems).toEqual(
      expect.arrayContaining([expect.stringContaining('stale-fixture.json')]),
    );
  });

  it('missing Finance folder fails naming the folder', () => {
    const missing = join(root, 'no-finance');
    writeFixture(
      'app-state-valid.json',
      'samples/app-state-valid.json',
      SAMPLE,
    );

    const result = compareFixtures({ fixturesDir, financeDir: missing });

    expect(result).toEqual({
      ok: false,
      problems: [expect.stringContaining(missing)],
    });
  });

  it('missing samples folder fails naming the Finance folder', () => {
    rmSync(join(financeDir, 'samples'), { recursive: true });

    const result = compareFixtures({ fixturesDir, financeDir });

    expect(result).toEqual({
      ok: false,
      problems: [expect.stringContaining(financeDir)],
    });
  });

  it('missing fixtures folder fails naming the folder', () => {
    rmSync(fixturesDir, { recursive: true });

    expect(compareFixtures({ fixturesDir, financeDir })).toEqual({
      ok: false,
      problems: [expect.stringContaining(fixturesDir)],
    });
  });

  it('fixture without a source is skipped', () => {
    writeJson(join(fixturesDir, 'no-source.json'), { input: SAMPLE });

    expect(compareFixtures({ fixturesDir, financeDir })).toEqual({
      ok: true,
      problems: [],
    });
  });

  it('non-JSON files in the fixtures folder are ignored', () => {
    writeSample('app-state-valid.json', SAMPLE);
    writeFixture(
      'app-state-valid.json',
      'samples/app-state-valid.json',
      SAMPLE,
    );
    writeFileSync(join(fixturesDir, 'README.md'), '# not JSON\n');

    expect(compareFixtures({ fixturesDir, financeDir })).toEqual({
      ok: true,
      problems: [],
    });
  });

  it('doc-sourced fixtures are not compared', () => {
    writeFixture(
      'doc-valid-plan-with-remaining.json',
      'docs/budget-domain-model.md#valid-plan-with-remaining',
      { ...SAMPLE, salary: 1 },
    );

    expect(compareFixtures({ fixturesDir, financeDir })).toEqual({
      ok: true,
      problems: [],
    });
  });

  it('non app-state samples need no fixture', () => {
    writeSample('legacy-cli-export.json', { salary: 5000 });

    expect(compareFixtures({ fixturesDir, financeDir })).toEqual({
      ok: true,
      problems: [],
    });
  });
});

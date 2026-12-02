import { resolve } from 'node:path';
import { compareFixtures } from './compare-fixtures';

const result = compareFixtures({
  fixturesDir: resolve('test/fixtures/allocation'),
  financeDir: resolve('../Finance'),
});

if (result.ok) {
  console.log('Fixture inputs match the samples in ../Finance.');
} else {
  result.problems.forEach((problem) => console.error(problem));
  process.exitCode = 1;
}

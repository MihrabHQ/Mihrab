/**
 * What is checked, and when: a commit gets the small check, a release gets
 * everything (.github/workflows/release-checks.yml). A list that leaves
 * something out is green for the wrong reason, so here is what must be on
 * each.
 */
import { spawnSync } from 'child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

const { jobsFor, decide, sinceGreen } = require('../scripts/ci/native-changes.ts');
const { verdict, neverStarted, WAITS } = require('../scripts/ci/runner-retry.ts');
const { dateTests } = require('../scripts/ci/date-tests.ts');

const read = (f: string) => readFileSync(path.join(__dirname, '..', f), 'utf8');
const all = { android: true, apple: true };
const none = { android: false, apple: false };
const apple = { ...none, apple: true };

describe('which native builds a pull request needs', () => {
  it.each([
    [['src/screens/TodayScreen.tsx', 'App.tsx', '__tests__/a.test.ts', 'CHANGELOG.md'], none],
    [['data/hijri/v1/overrides.json', 'desktop/package.json', 'docs/index.html'], none],
    [['.github/workflows/ci.yml', 'tsconfig.app.json', 'jest.config.js'], none],
    [['ios/PrayerApp/ReciteFbank.swift', 'scripts/build-catalyst.sh'], apple],
    // The Swift's own tests run in the iOS job.
    [['contract-tests/fixtures.json'], apple],
    [['contract-tests/kotlin/src/test/kotlin/A.kt'], none],
    [['__tests__/fixtures/recite/fbank.json', 'scripts/contract-test-native.sh'], apple],
    [['ios/README.md'], none],
    [['android/app/build.gradle'], { ...none, android: true }],
    [['contrib/fdroid/com.prayer_times.yml'], { ...none, android: true }],
    [['ios/Podfile', 'android/gradle.properties'], all],
    [['src/native/specs/NativeAlerts.ts'], all],
    [['package-lock.json'], all],
    [['patches/react-native+0.87.1.patch'], all],
    [['metro.config.js'], all],
    [['.github/workflows/native.yml'], all],
    [['scripts/fdroid-check.sh'], all],
    [['a-new-folder/file.bin'], all],
    [[], none],
  ])('%j', (files, jobs) => {
    expect(jobsFor(files)).toEqual(jobs);
  });

  const files = (...f: object[]) => (n: number) => (n === 1 ? f : []);
  it('counts a file that moved out of a native folder', () => {
    expect(decide(files({ filename: 'docs/a.kt', previous_filename: 'android/a.kt' }))).toMatchObject({ ...none, android: true });
  });
  it('builds everything for a release, and when it cannot tell', () => {
    expect(decide(null)).toMatchObject(all);
    expect(decide(() => Array(100).fill({ filename: 'docs/a.md' }))).toMatchObject(all);
    expect(decide(() => { throw new Error('GitHub not answering'); })).toMatchObject(all);
  });
});

describe('which native builds the release checks need', () => {
  it('and they are known by their name', () => {
    expect(read('.github/workflows/release-checks.yml')).toMatch(/^name: Release checks$/m);
    expect(read('scripts/ci/native-changes.ts')).toContain("workflow === 'Release checks'");
  });
  const since = (...f: string[]) => () => f;
  it('Android always, Apple when something of its has changed', () => {
    expect(sinceGreen(since('src/screens/TodayScreen.tsx', 'data/prayer-times/a.json'))).toMatchObject({ ...none, android: true });
    expect(sinceGreen(since())).toMatchObject({ ...none, android: true });
    expect(sinceGreen(since('src/a.ts', 'ios/Podfile'))).toMatchObject(all);
    expect(sinceGreen(since(...Array(900).fill('src/a.ts'), 'package-lock.json'))).toMatchObject(all);
  });
  it('everything when it cannot tell', () => {
    expect(sinceGreen(() => null)).toMatchObject(all);
    expect(sinceGreen(() => { throw new Error('GitHub not answering'); })).toMatchObject(all);
  });
});

describe('what is asked before a push', () => {
  const { preflight } = JSON.parse(read('package.json')).scripts;
  it('is what the night and a release would find otherwise', () => {
    for (const s of ['ci/strict.ts', 'other-clock.sh', 'pages-check.sh', 'compiler-differential.ts', 'fdroid-check.sh', 'desktop-types.mts']) expect(preflight).toContain(s);
    for (const s of ['budgets.ts bundle', 'budgets.ts web', 'large-text.ts "$lang" --wide', 'web-check.ts']) expect(read('scripts/pages-check.sh')).toContain(s);
  });
});

describe('the tests that run in both time zones', () => {
  it('has the ones that have caught a clock before', () => {
    expect(dateTests()).toEqual(
      expect.arrayContaining(['khatmahClockChange', 'dst.spring', 'historyWeeks', 'alertPlan', 'islamicDay'].map(n => `__tests__/${n}.test.ts`)),
    );
  });
});

describe('a run that GitHub had no machine for', () => {
  const starved = { id: 1, name: 'iOS simulator', conclusion: 'cancelled', steps: [] };
  const broken = { id: 2, name: 'jest 1/4', conclusion: 'failure', steps: [{ name: 'Jest', conclusion: 'failure' }] };
  // Red because another is. It kept every starved run of CI from being run again (December 2026).
  const sum = { id: 3, name: 'test', conclusion: 'failure', steps: [{ name: 'Set up job', conclusion: 'success' }, { name: 'Every job is green', conclusion: 'failure' }] };
  const fine = { id: 4, name: 'Android', conclusion: 'success', steps: [{ name: 'Build', conclusion: 'success' }] };
  const said: Record<number, string[]> = {
    1: ['The job was not acquired by Runner of type hosted even after multiple attempts'],
    2: ['Process completed with exit code 1.'],
    3: ['Process completed with exit code 1.'],
  };
  const ask = (jobs: unknown[], attempt = 1, newest = 10, notes = said) =>
    verdict({ id: 10, run_attempt: attempt }, jobs, (j: { id: number }) => notes[j.id] ?? [], newest);

  it('is run again, the job that sums the others up or not', () => {
    expect(ask([fine, starved, sum])).toMatchObject({ wait: 0 });
    expect(ask([starved], 3)).toMatchObject({ wait: 10 });
  });
  it('is left when a job failed on its own', () => {
    expect(ask([starved, broken, sum])).toEqual({ wait: null, why: '"jest 1/4" failed on its own' });
  });
  it('is left when a newer run has replaced it, and in the end', () => {
    expect(ask([starved], 1, 11)).toEqual({ wait: null, why: 'a newer run has replaced it' });
    expect(ask([starved], WAITS.length + 1).wait).toBeNull();
    expect(ask([]).wait).toBeNull();
  });
  it('a machine lost at work is tried once more, no oftener: a job that eats the memory looks the same', () => {
    const lost = { 2: ['The hosted runner lost communication with the server.'] };
    expect(ask([broken], 1, 10, lost)).toMatchObject({ wait: 0 });
    expect(ask([broken], 2, 10, lost).wait).toBeNull();
  });
  it('a job that stopped in GitHub’s own steps is tried once more, one that got to ours is not', () => {
    const checkout = 'Run actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1';
    const at = (...steps: [string, string][]) => ({ id: 5, name: 'jest 3/4', conclusion: 'cancelled', steps: steps.map(([name, conclusion]) => ({ name, conclusion })) });
    const stuck = at(['Set up job', 'success'], [checkout, 'cancelled'], ['Jest', 'skipped']);
    expect(ask([stuck])).toMatchObject({ wait: 0 });
    expect(ask([stuck], 2).wait).toBeNull();
    expect(ask([stuck, broken]).wait).toBeNull();
    expect(ask([at([checkout, 'success'], ['Jest', 'cancelled'])]).wait).toBeNull();
    expect(ask([at(['Jest', 'failure'], ['Run actions/upload-artifact@cf43', 'failure'])]).wait).toBeNull();
    expect(ask([at(['Run actions/dependency-review-action@bbc4', 'failure'])]).wait).toBeNull();
  });
  it('is known without the notes: nothing in it ever began', () => {
    expect(neverStarted([fine, starved, sum])).toBe(true);
    expect(neverStarted([starved, broken])).toBe(false);
    expect(neverStarted([fine])).toBe(false);
  });
  it('has time for its longest wait', () => {
    const minutes = Number(/timeout-minutes: (\d+)/.exec(read('.github/workflows/runner-retry.yml'))![1]);
    expect(minutes).toBeGreaterThan(Math.max(...WAITS) + 5);
  });
});

describe('scripts/ci/again.sh', () => {
  const again = (script: string) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'again-'));
    writeFileSync(path.join(dir, 'x.sh'), `echo x >> ${dir}/n\n${script}`);
    const r = spawnSync('bash', [path.join(__dirname, '../scripts/ci/again.sh'), 'bash', path.join(dir, 'x.sh')], { env: { ...process.env, AGAIN_WAITS: '0 0' } });
    return { code: r.status, times: readFileSync(path.join(dir, 'n'), 'utf8').trim().split('\n').length };
  };
  it('runs a command again when a registry turned it away, three times in all', () => {
    expect(again('echo "Could not GET \'https://repo.maven.apache.org/a.pom\'. Received status code 429 from server"; exit 1')).toEqual({ code: 1, times: 3 });
  });
  it('fails at once on anything else, with the same code', () => {
    expect(again('echo "e: Main.kt: unresolved reference"; exit 7')).toEqual({ code: 7, times: 1 });
    expect(again('exit 0')).toEqual({ code: 0, times: 1 });
  });
});

describe('a commit and a release', () => {
  const ci = read('.github/workflows/ci.yml');
  const native = read('.github/workflows/native.yml');
  const desktop = read('.github/workflows/desktop.yml');
  const triggers = (yml: string) => yml.slice(yml.indexOf('\non:'), yml.indexOf('\njobs:'));
  const notOnAPush = [...ci.matchAll(/^ {2}([a-z-]+):\n {4}if: github\.event_name != 'push'/gm)].map(m => m[1]);

  it('a commit gets the types, the lint and all of jest, and nothing else', () => {
    expect(notOnAPush).toEqual(['jest-clocks', 'compiled', 'weight', 'contract-swift', 'contract-kotlin']);
    for (const yml of [native, desktop, read('.github/workflows/release-checks.yml')]) expect(triggers(yml)).not.toMatch(/push:\n +branches/);
  });
  it('a release gets all three workflows, and the night does', () => {
    const all3 = read('.github/workflows/release-checks.yml');
    for (const [n, yml] of Object.entries({ ci, native, desktop })) {
      expect(all3).toContain(`uses: ./.github/workflows/${n}.yml`);
      expect(triggers(yml)).toContain('\n  workflow_call:');
    }
    expect(triggers(all3)).toMatch(/schedule:[^]*workflow_dispatch:/);
    expect(native).toContain('name: [iOS simulator, Mac Catalyst]');
    expect(read('.github/workflows/runner-retry.yml')).toContain('Release checks');
  });
  it('a commit needs no Mac: GitHub is out of them for hours at a time', () => {
    expect(ci).not.toMatch(/runs-on: *(macos|xcode)/);
    expect(native).toContain('scripts/contract-test-native.sh swift && ios/CompassTests/run.sh');
  });
  it('ends in one job that waits for every other', () => {
    const jobs = [...ci.slice(ci.indexOf('\njobs:')).matchAll(/^ {2}([a-z-]+):$/gm)].map(m => m[1]);
    const needs = /^ {4}needs: \[(.*)\]$/m.exec(ci)![1].split(', ');
    expect(needs).toEqual(jobs.filter(j => j !== 'test'));
    expect(jobs[jobs.length - 1]).toBe('test');
  });
  it('runs every quarter of the suite', () => {
    expect(ci).toContain('shard: [1, 2, 3, 4]');
    expect(ci).toContain('--shard=${{ matrix.shard }}/4');
  });
});

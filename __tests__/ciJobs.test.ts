/**
 * What CI runs, and what it leaves out.
 *
 * A push builds only the native apps it can have changed, and runs only the
 * date tests in the second time zone. Both are lists, and a list that leaves
 * something out is green for the wrong reason, so here is what must be on
 * them, and what happens to a path neither knows.
 */
import { spawnSync } from 'child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { NATIVE_JOBS } from '../scripts/release/preflight.ts';

const { jobsFor, decide, BUILD_JOBS } = require('../scripts/ci/native-changes.ts');
const { verdict, neverStarted, WAITS } = require('../scripts/ci/runner-retry.ts');
const { dateTests } = require('../scripts/ci/date-tests.ts');

const read = (f: string) => readFileSync(path.join(__dirname, '..', f), 'utf8');
const all = { android: true, ios: true, mac: true };
const none = { android: false, ios: false, mac: false };
const iosOnly = { ...none, ios: true };
const apple = { ...iosOnly, mac: true };

describe('which native builds a change needs', () => {
  it.each([
    [['src/screens/TodayScreen.tsx', 'App.tsx', '__tests__/a.test.ts', 'CHANGELOG.md'], none],
    [['data/hijri/v1/overrides.json', 'desktop/package.json', 'docs/index.html'], none],
    [['.github/workflows/ci.yml', 'tsconfig.app.json', 'jest.config.js'], none],
    // The iOS build compiles it as the Mac's does; the Mac's waits for the night.
    [['ios/PrayerApp/ReciteFbank.swift'], iosOnly],
    [['ios/PrayerApp/Info.plist'], apple],
    [['ios/PrayerApp.xcodeproj/project.pbxproj'], apple],
    [['ios/Podfile.lock'], apple],
    [['scripts/build-catalyst.sh'], apple],
    // It asks whether it is on a Mac.
    [['ios/Contract/TilawahCard.swift'], apple],
    // Gone: it may have.
    [['ios/PrayerApp/NoLongerThere.swift'], apple],
    // The Swift's own tests run in the iOS job.
    [['contract-tests/fixtures.json'], iosOnly],
    [['contract-tests/kotlin/src/test/kotlin/A.kt'], none],
    [['__tests__/fixtures/recite/fbank.json', 'scripts/contract-test-native.sh'], iosOnly],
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

  const at = { repo: 'MihrabHQ/Mihrab', sha: 'c0ffee1234', pull: '7' };
  const run = (event: string, answers: Record<string, unknown>) =>
    decide({ ...at, event }, (p: string) => {
      const key = Object.keys(answers).find(k => p.includes(k));
      if (!key && p.includes('status=completed') && Object.keys(answers).length) return { workflow_runs: [{ id: 1, conclusion: 'cancelled' }] };
      if (!key) throw new Error(`no answer for ${p}`);
      return answers[key];
    });

  it('counts a push from the last GREEN run, so a cancelled one leaves its changes on the list', () => {
    const d = run('push', {
      'branch=main&status=success': { workflow_runs: [{ head_sha: 'abc1234' }] },
      'compare/abc1234...c0ffee1234': { status: 'ahead', files: [{ filename: 'src/a.ts' }, { filename: 'ios/Podfile' }] },
    });
    expect(d).toMatchObject(apple);
  });

  it('builds everything while the last run is red: a push that skipped the Mac cannot make it green', () => {
    const d = run('push', {
      'status=completed': { workflow_runs: [{ id: 9, conclusion: 'cancelled' }, { id: 8, conclusion: 'failure' }] },
      'runs/8/jobs': { jobs: [{ name: 'Mac Catalyst', conclusion: 'failure', steps: [{ name: 'Build', conclusion: 'failure' }] }] },
      'branch=main&status=success': { workflow_runs: [{ head_sha: 'abc1234' }] },
      compare: { status: 'ahead', files: [{ filename: 'src/a.ts' }] },
    });
    expect(d).toMatchObject({ ...all, why: 'run 8 is red' });
  });

  it('a run GitHub had no machine for is not a red one: the next push builds what changed and no more', () => {
    const d = run('push', {
      'status=completed': { workflow_runs: [{ id: 8, conclusion: 'failure' }, { id: 7, conclusion: 'success' }] },
      'runs/8/jobs': { jobs: [{ name: 'Android', conclusion: 'success', steps: [{}] }, { name: 'iOS simulator', conclusion: 'cancelled', steps: [] }] },
      'branch=main&status=success': { workflow_runs: [{ head_sha: 'abc1234' }] },
      compare: { status: 'ahead', files: [{ filename: 'ios/PrayerApp/ReciteFbank.swift' }] },
    });
    expect(d).toMatchObject(iosOnly);
  });

  it('counts a file that moved out of a native folder', () => {
    const d = run('push', {
      'status=success': { workflow_runs: [{ head_sha: 'abc1234' }] },
      compare: { status: 'ahead', files: [{ filename: 'docs/a.kt', previous_filename: 'android/a.kt' }] },
    });
    expect(d).toMatchObject({ ...none, android: true });
  });

  it.each([
    ['no green run', { 'status=success': { workflow_runs: [] } }],
    ['history rewritten', { 'status=success': { workflow_runs: [{ head_sha: 'a' }] }, compare: { status: 'diverged', files: [] } }],
    ['a list GitHub cut off', { 'status=success': { workflow_runs: [{ head_sha: 'a' }] }, compare: { status: 'ahead', files: Array(300).fill({ filename: 'docs/a.md' }) } }],
    ['GitHub not answering', {}],
  ])('builds everything when it cannot tell: %s', (_why, answers) => {
    expect(run('push', answers)).toMatchObject(all);
  });

  it('at night builds everything, unless a run built all three of this commit', () => {
    const jobs = (last: string) => ({
      'head_sha=c0ffee1234': { workflow_runs: [{ id: 5 }] },
      'runs/5/jobs': { jobs: [{ name: 'Android', conclusion: 'success' }, { name: 'iOS simulator', conclusion: 'success' }, { name: 'Mac Catalyst', conclusion: last }] },
    });
    expect(run('schedule', jobs('success'))).toMatchObject(none);
    // A green run that built nothing for the Mac is not a whole one.
    expect(run('schedule', jobs('skipped'))).toMatchObject(all);
    expect(run('workflow_dispatch', {})).toMatchObject(all);
  });

  it('names the jobs as native.yml and the release do', () => {
    const yml = read('.github/workflows/native.yml');
    expect(yml).toMatch(/^ {4}name: Android$/m);
    for (const n of BUILD_JOBS.slice(1)) expect(yml).toContain(`matrix.name == '${n}'`);
    expect(NATIVE_JOBS).toEqual(BUILD_JOBS);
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
    expect(ask([starved], 3)).toMatchObject({ wait: 20 });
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

describe('ci.yml', () => {
  const ci = read('.github/workflows/ci.yml');
  it('needs no Mac: GitHub is out of them for hours at a time', () => {
    expect(ci).not.toMatch(/runs-on: *(macos|xcode)/);
    for (const f of readdirSync(path.join(__dirname, '../.github/workflows'))) expect(read(`.github/workflows/${f}`)).not.toMatch(/runs-on:.*macos-latest/);
    expect(read('.github/workflows/native.yml')).toContain('scripts/contract-test-native.sh swift && ios/CompassTests/run.sh');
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

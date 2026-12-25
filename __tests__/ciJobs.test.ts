/**
 * What CI runs, and what it leaves out.
 *
 * A push builds only the native apps it can have changed, and runs only the
 * date tests in the second time zone. Both are lists, and a list that leaves
 * something out is green for the wrong reason, so here is what must be on
 * them, and what happens to a path neither knows.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { NATIVE_JOBS } from '../scripts/release/preflight.ts';

const { jobsFor, decide, BUILD_JOBS } = require('../scripts/ci/native-changes.ts');
const { dateTests } = require('../scripts/ci/date-tests.ts');

const read = (f: string) => readFileSync(path.join(__dirname, '..', f), 'utf8');
const both = { android: true, apple: true };
const none = { android: false, apple: false };

describe('which native builds a change needs', () => {
  it.each([
    [['src/screens/TodayScreen.tsx', 'App.tsx', '__tests__/a.test.ts', 'CHANGELOG.md'], none],
    [['data/hijri/v1/overrides.json', 'desktop/package.json', 'docs/index.html'], none],
    [['.github/workflows/ci.yml', 'tsconfig.app.json', 'jest.config.js'], none],
    [['ios/PrayerApp/AlertPlan.swift'], { android: false, apple: true }],
    [['ios/README.md'], none],
    [['android/app/build.gradle'], { android: true, apple: false }],
    [['contrib/fdroid/com.prayer_times.yml'], { android: true, apple: false }],
    [['ios/Podfile', 'android/gradle.properties'], both],
    [['src/native/specs/NativeAlerts.ts'], both],
    [['package-lock.json'], both],
    [['patches/react-native+0.87.1.patch'], both],
    [['metro.config.js'], both],
    [['.github/workflows/native.yml'], both],
    [['scripts/fdroid-check.sh'], both],
    [['a-new-folder/file.bin'], both],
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
      'compare/abc1234...c0ffee1234': { status: 'ahead', files: [{ filename: 'src/a.ts' }, { filename: 'ios/a.swift' }] },
    });
    expect(d).toMatchObject({ android: false, apple: true });
  });

  it('builds everything while the last run is red: a push that skipped the Mac cannot make it green', () => {
    const d = run('push', {
      'status=completed': { workflow_runs: [{ id: 9, conclusion: 'cancelled' }, { id: 8, conclusion: 'failure' }] },
      'branch=main&status=success': { workflow_runs: [{ head_sha: 'abc1234' }] },
      compare: { status: 'ahead', files: [{ filename: 'src/a.ts' }] },
    });
    expect(d).toMatchObject({ ...both, why: 'run 8 is red' });
  });

  it('counts a file that moved out of a native folder', () => {
    const d = run('push', {
      'status=success': { workflow_runs: [{ head_sha: 'abc1234' }] },
      compare: { status: 'ahead', files: [{ filename: 'docs/a.kt', previous_filename: 'android/a.kt' }] },
    });
    expect(d).toMatchObject({ android: true, apple: false });
  });

  it.each([
    ['no green run', { 'status=success': { workflow_runs: [] } }],
    ['history rewritten', { 'status=success': { workflow_runs: [{ head_sha: 'a' }] }, compare: { status: 'diverged', files: [] } }],
    ['a list GitHub cut off', { 'status=success': { workflow_runs: [{ head_sha: 'a' }] }, compare: { status: 'ahead', files: Array(300).fill({ filename: 'docs/a.md' }) } }],
    ['GitHub not answering', {}],
  ])('builds everything when it cannot tell: %s', (_why, answers) => {
    expect(run('push', answers)).toMatchObject(both);
  });

  it('at night builds everything, unless a run built all three of this commit', () => {
    const jobs = (last: string) => ({
      'head_sha=c0ffee1234': { workflow_runs: [{ id: 5 }] },
      'runs/5/jobs': { jobs: [{ name: 'Android', conclusion: 'success' }, { name: 'iOS simulator', conclusion: 'success' }, { name: 'Mac Catalyst', conclusion: last }] },
    });
    expect(run('schedule', jobs('success'))).toMatchObject(none);
    // A green run that built nothing for the Mac is not a whole one.
    expect(run('schedule', jobs('skipped'))).toMatchObject(both);
    expect(run('workflow_dispatch', {})).toMatchObject(both);
  });

  it('names the jobs as native.yml and the release do', () => {
    const yml = read('.github/workflows/native.yml');
    for (const n of BUILD_JOBS) expect(yml).toMatch(new RegExp(`name: ${n}$`, 'm'));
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

describe('ci.yml', () => {
  const ci = read('.github/workflows/ci.yml');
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

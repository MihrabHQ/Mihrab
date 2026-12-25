#!/usr/bin/env node
/**
 * Which native builds a run of native.yml has to make.
 *
 * Most pushes touch only TypeScript, texts or data, and nothing a compiler
 * for Android, iOS or the Mac reads. Building all three for each of them
 * kept a Mac busy for an hour per push, and most of those runs were
 * cancelled by the next push before they said anything.
 *
 * What changed is counted from the last run that ended green, not from the
 * push before: a run that was cancelled or failed built nothing that can be
 * relied on, so its changes stay on the list until a run has built them.
 *
 *   by hand            everything
 *   every night        everything, unless this very commit was built whole
 *   a pull request     what the pull request changes
 *   a push             what changed since the last green run; everything
 *                      while the last run is red, so a build that broke at
 *                      night is not called green by a push that skipped it
 *
 * A path the lists below do not know counts for all three.
 *
 * The Mac app is the iOS app compiled again, with React built from source, on a
 * machine GitHub is short of: a push builds it for what can break it and not
 * iOS. That is anything but the code itself, and code that asks whether it is
 * on a Mac. The rest waits for the night, or for the release's own whole build.
 *
 * On a runner: node scripts/ci/native-changes.ts >> "$GITHUB_OUTPUT"
 */

import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { neverStarted } from './runner-retry.ts';

/** The names of the build jobs in native.yml; scripts/release/preflight.ts asks for the same three. */
const BUILD_JOBS = ['Android', 'iOS simulator', 'Mac Catalyst'];

const NOT_NATIVE = [
  /\.md$/,
  /^(src|__tests__|__mocks__|docs|data|tools|scripts|fastlane|release-notes|branding|desktop|garmin|contract-tests|jest|reports|LICENSES)\//,
  /^\.(claude|claude-recommended|github|maestro|vscode|idea)\//,
  /^(App\.tsx|NOTICE|LICENSE|REUSE\.toml|tsconfig[^/]*\.json|jest[^/]*\.js|\.(gitignore|gitattributes|git-blame-ignore-revs|eslintignore|prettierrc\.js|watchmanconfig|editorconfig)|eslint\.config\.js)$/,
];

/** Under a folder above, and read by a build all the same. */
const NATIVE_ALL_THE_SAME = [
  /^src\/native\/specs\//,
  /^scripts\/(ci\/native-changes\.ts|contract-test-native\.sh|build-catalyst\.sh|fdroid-check\.sh)$/,
  /^\.github\/workflows\/native\.yml$/,
  // What the Swift's own tests read; the iOS job runs them.
  /^(contract-tests\/(?!kotlin\/)|__tests__\/fixtures\/recite\/)/,
];

const ANDROID_ONLY = /^(android|contrib\/fdroid)\//;
const APPLE_ONLY = /^(ios|contract-tests|__tests__\/fixtures\/recite)\/|^scripts\/(contract-test-native|build-catalyst)\.sh$/;

/** Compiled for iOS and for the Mac alike, or only read by the Swift's tests. */
const IOS_WILL_DO = /^ios\/.*\.(swift|h|m|mm|strings|stringsdict|xcstrings|json|png|caf|sh)$|^(contract-tests|__tests__)\/|^scripts\/contract-test-native\.sh$/;
const ASKS_FOR_A_MAC = /macCatalyst|TARGET_OS_MACCATALYST|isMacCatalystApp|TARGET_OS_OSX/;

/** Whether the file, as it is now, has something in it for the Mac alone. One that is gone may have had. */
function asksForAMac(file: string): boolean {
  try {
    return ASKS_FOR_A_MAC.test(fs.readFileSync(path.join(import.meta.dirname, '../..', file), 'utf8'));
  } catch {
    return true;
  }
}

function jobsFor(files: any, forAMac: (file: string) => boolean = asksForAMac) {
  let android = false;
  let ios = false;
  let mac = false;
  for (const f of files) {
    if (NOT_NATIVE.some(r => r.test(f)) && !NATIVE_ALL_THE_SAME.some(r => r.test(f))) continue;
    if (!APPLE_ONLY.test(f)) android = true;
    if (ANDROID_ONLY.test(f)) continue;
    ios = true;
    if (!IOS_WILL_DO.test(f) || (f.startsWith('ios/') && forAMac(f))) mac = true;
  }
  return { android, ios, mac };
}

const EVERYTHING = { android: true, ios: true, mac: true };
const NOTHING = { android: false, ios: false, mac: false };

/**
 * `api(path)` reads GitHub and gives the parsed answer. Anything it cannot
 * answer ends in everything being built: a check that is not sure builds.
 */
function decide({ event, repo, sha, pull }: any, api: { (p: any): any; (arg0: string): { (): any; new(): any; workflow_runs: any[]; jobs: any; }; }) {
  if (event === 'workflow_dispatch') return { ...EVERYTHING, why: 'started by hand' };
  try {
    if (event === 'schedule') {
      const runs = api(`repos/${repo}/actions/workflows/native.yml/runs?head_sha=${sha}&status=success&per_page=20`).workflow_runs;
      for (const run of runs) {
        const jobs = api(`repos/${repo}/actions/runs/${run.id}/jobs?per_page=50`).jobs;
        if (BUILD_JOBS.every(n => jobs.some((j: any) => j.name === n && j.conclusion === 'success'))) {
          return { ...NOTHING, why: `run ${run.id} built all of ${sha.slice(0, 7)} already` };
        }
      }
      return { ...EVERYTHING, why: 'the nightly run' };
    }
    let base;
    let files;
    if (event === 'pull_request') {
      files = [];
      for (let page = 1; page <= 11; page++) {
        const some = api(`repos/${repo}/pulls/${pull}/files?per_page=100&page=${page}`);
        files.push(...some);
        if (some.length < 100) break;
        if (page === 11) return { ...EVERYTHING, why: 'too many files to list' };
      }
      base = `pull request ${pull}`;
    } else {
      const ended = api(`repos/${repo}/actions/workflows/native.yml/runs?branch=main&status=completed&per_page=20`).workflow_runs;
      // The last that said anything: not one replaced while it waited, nor one
      // GitHub had no machine for (the retry sees to those).
      const verdict = ended.find((r: any) => {
        if (r.conclusion === 'success') return true;
        return r.conclusion !== 'cancelled' && !neverStarted(api(`repos/${repo}/actions/runs/${r.id}/jobs?per_page=50`).jobs);
      });
      if (verdict && verdict.conclusion !== 'success') return { ...EVERYTHING, why: `run ${verdict.id} is red` };
      const last = api(`repos/${repo}/actions/workflows/native.yml/runs?branch=main&status=success&per_page=1`).workflow_runs[0];
      if (!last) return { ...EVERYTHING, why: 'no green run to count from' };
      const diff = api(`repos/${repo}/compare/${last.head_sha}...${sha}`);
      // GitHub lists 300 files at most, and a green run off this line of
      // history (a force-push) says nothing about it.
      if (diff.files.length >= 300) return { ...EVERYTHING, why: 'too many files to list' };
      if (!['ahead', 'identical'].includes(diff.status)) return { ...EVERYTHING, why: `the last green run is not behind this commit (${diff.status})` };
      files = diff.files;
      base = `since ${last.head_sha.slice(0, 7)}, the last green run`;
    }
    // A file that moved counts where it was and where it is.
    const names = files.flatMap((f: { previous_filename: any; filename: any; }) => (f.previous_filename ? [f.filename, f.previous_filename] : [f.filename]));
    return { ...jobsFor(names), why: `${names.length} files, ${base}` };
  } catch (e: any) {
    return { ...EVERYTHING, why: `could not tell (${String(e.message).split('\n')[0]})` };
  }
}

export { jobsFor, decide, BUILD_JOBS };

if (process.argv[1] === import.meta.filename) {
  const api: any = (p: string) => JSON.parse(execFileSync('gh', ['api', p], { encoding: 'utf8', maxBuffer: 64 << 20 }));
  const { GITHUB_EVENT_NAME: event, GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, PULL: pull, GITHUB_STEP_SUMMARY: summary } = process.env;
  const d = decide({ event, repo, sha, pull }, api);
  const word = (b: boolean) => (b ? 'build' : 'skip');
  const said = `Android: ${word(d.android)}. iOS: ${word(d.ios)}. Mac: ${word(d.mac)}. (${d.why})`;
  console.error(said);
  if (summary) fs.appendFileSync(summary, `${said}\n`);
  const apple = [d.ios && 'iOS simulator', d.mac && 'Mac Catalyst'].filter(Boolean);
  console.log(`android=${d.android}\napple=${JSON.stringify(apple)}`);
}

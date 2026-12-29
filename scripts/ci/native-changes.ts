#!/usr/bin/env node
/**
 * Which native builds a run of native.yml has to make: for a pull request,
 * what it changes; for the release checks, at night and for a release, Android
 * and, for Apple, what has changed since the last ones that were green;
 * otherwise (native.yml by hand) all of them. A push to main makes none
 * (.github/workflows/release-checks.yml).
 *
 * WHY NOT APPLE EVERY TIME. GitHub is short of Macs: on 28 December the night's
 * run was cancelled four times over in three hours for want of one, to compile
 * the same Swift as the night before. What a green run compiled, and nothing
 * has touched since, compiles. (Android's build has the app's JavaScript
 * in it, and is weighed; a Linux machine is there at once.)
 *
 * A path the lists below do not know counts for Android and Apple both, and a
 * list of files that cannot be read builds everything.
 *
 * On a runner: node scripts/ci/native-changes.ts >> "$GITHUB_OUTPUT"
 */

import { execFileSync } from 'child_process';
import fs from 'fs';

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

type Builds = { android: boolean; apple: boolean };

export function jobsFor(files: string[]): Builds {
  const native = files.filter(f => !NOT_NATIVE.some(r => r.test(f)) || NATIVE_ALL_THE_SAME.some(r => r.test(f)));
  return { android: native.some(f => !APPLE_ONLY.test(f)), apple: native.some(f => !ANDROID_ONLY.test(f)) };
}

type Changed = { filename: string; previous_filename?: string };

/** `page(n)` gives the nth hundred of the pull request's files. */
export function decide(page: ((n: number) => Changed[]) | null): Builds & { why: string } {
  const all = (why: string) => ({ android: true, apple: true, why });
  if (!page) return all('not a pull request');
  try {
    const files: Changed[] = [];
    for (let n = 1; ; n++) {
      if (n === 11) return all('too many files to list');
      const some = page(n);
      files.push(...some);
      if (some.length < 100) break;
    }
    // A file that moved counts where it was and where it is.
    const names = files.flatMap(f => (f.previous_filename ? [f.filename, f.previous_filename] : [f.filename]));
    return { ...jobsFor(names), why: `${names.length} files` };
  } catch (e) {
    return all(`could not tell (${String((e as Error).message).split('\n')[0]})`);
  }
}

/** `since()` names the files that differ between the last green release checks and this commit. */
export function sinceGreen(since: () => string[] | null): Builds & { why: string } {
  const all = (why: string) => ({ android: true, apple: true, why });
  try {
    const files = since();
    if (!files) return all('no green release checks to start from');
    return { android: true, apple: jobsFor(files).apple, why: `${files.length} files since the last green release checks` };
  } catch (e) {
    return all(`could not tell (${String((e as Error).message).split('\n')[0]})`);
  }
}

if (process.argv[1] === import.meta.filename) {
  const { GITHUB_REPOSITORY: repo, PULL: pull, GITHUB_STEP_SUMMARY: summary, GITHUB_WORKFLOW: workflow } = process.env;
  const api = (p: string) => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/${p}`], { encoding: 'utf8', maxBuffer: 64 << 20 }));
  const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64 << 20 });
  const since = () => {
    const last = api('actions/workflows/release-checks.yml/runs?branch=main&status=success&per_page=1').workflow_runs[0];
    if (!last) return null;
    // Asked of git, the one commit fetched: GitHub's own list stops at three hundred files.
    git('fetch', '-q', '--depth=1', 'origin', last.head_sha);
    return git('diff', '--name-only', '--no-renames', last.head_sha, 'HEAD').split('\n').filter(Boolean);
  };
  const page = (n: number) => api(`pulls/${pull}/files?per_page=100&page=${n}`) as Changed[];
  const d = workflow === 'Release checks' ? sinceGreen(since) : decide(pull ? page : null);
  const word = (b: boolean) => (b ? 'build' : 'skip');
  const said = `Android: ${word(d.android)}. iOS and Mac: ${word(d.apple)}. (${d.why})`;
  console.error(said);
  if (summary) fs.appendFileSync(summary, `${said}\n`);
  console.log(`android=${d.android}\napple=${d.apple}`);
}

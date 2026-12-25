#!/usr/bin/env node
/**
 * Which native builds a run of native.yml has to make: for a pull request,
 * what it changes; otherwise (a release, the night, by hand) all of them. A
 * push to main makes none (.github/workflows/release-checks.yml).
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

if (process.argv[1] === import.meta.filename) {
  const { GITHUB_REPOSITORY: repo, PULL: pull, GITHUB_STEP_SUMMARY: summary } = process.env;
  const page = (n: number) =>
    JSON.parse(execFileSync('gh', ['api', `repos/${repo}/pulls/${pull}/files?per_page=100&page=${n}`], { encoding: 'utf8', maxBuffer: 64 << 20 })) as Changed[];
  const d = decide(pull ? page : null);
  const word = (b: boolean) => (b ? 'build' : 'skip');
  const said = `Android: ${word(d.android)}. iOS and Mac: ${word(d.apple)}. (${d.why})`;
  console.error(said);
  if (summary) fs.appendFileSync(summary, `${said}\n`);
  console.log(`android=${d.android}\napple=${d.apple}`);
}

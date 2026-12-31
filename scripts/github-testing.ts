#!/usr/bin/env node
// The testing channel for Obtainium: MihrabHQ/Mihrab-testing, a repository
// with a README and releases, and no code (docs/DISTRIBUTION.md §3).
//
//   node scripts/github-testing.ts <build number> [--dry-run]
//
// Builds the GitHub APK of this commit with that number, checks it, and
// publishes it there. It is run by the two things that feed Play's internal
// testing track, so that the two channels always hold the same build: by
// `play-release.ts internal` with an unreleased one, and by the release tool
// with a release. By hand only to try again where one of them could not.
//
// ANOTHER REPOSITORY, and not a pre-release beside the releases: F-Droid
// looks for versions among this one's tags, and everyone who watches it is
// mailed for every release.
//
// THE NUMBER IS IN THE NAME, "3.1.0-381", on the release and inside the APK
// (`-PinternalVersionName`). Obtainium compares the two: with every test
// build called 3.1.0 it gives up on comparing at all.
//
// The same signing key as every APK on GitHub, so it installs over one from
// there and the next release installs over it.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JDK, RELEASE_CERT } from './release/common.ts';

export const TESTING_REPO = 'MihrabHQ/Mihrab-testing';
const SOURCE = 'https://github.com/MihrabHQ/Mihrab';
const ROOT = path.resolve(import.meta.dirname, '..');
const APK = path.join(ROOT, 'android/app/build/outputs/apk/github/release/app-github-release.apk');
/** Changed by every pod install, and of no Android build. */
const NOT_OF_IT = new Set(['ios/Podfile.lock', 'ios/PrayerApp/PrivacyInfo.xcprivacy']);
/** GitHub takes 125 000 characters, and nobody reads them. */
const NOTES_MAX = 12_000;

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv = process.env): string {
  const r = spawnSync(cmd, args, { cwd: ROOT, env, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 3).join(' ')}: ${(r.stderr || r.stdout || String(r.error)).trim().slice(-600)}`);
  return r.stdout.trim();
}
const git = (...args: string[]) => run('git', args);

/** What a build is called on the channel and inside itself. */
export const testingName = (version: string, code: number) => `${version}-${code}`;

/** The lines CHANGELOG.md gained, as they stand there: `git diff -U0` of the file. Pure. */
export function changelogAdded(diff: string): string {
  return diff
    .split('\n')
    .filter(l => l.startsWith('+') && !l.startsWith('+++'))
    .map(l => l.slice(1))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function testingNotes(o: { version: string; code: number; sha: string; changes: string }): string {
  const changes = o.changes.length > NOTES_MAX ? `${o.changes.slice(0, o.changes.lastIndexOf('\n', NOTES_MAX))}\n\n…` : o.changes;
  return `A test build of Mihrab, ahead of the next release. It may have faults the releases do not.

${changes ? `## New since the last test build\n\n${changes}\n\n` : ''}Something wrong? [Tell us](${SOURCE}/issues), with "${testingName(o.version, o.code)}" in it.

Built from ${SOURCE}/commit/${o.sha}
`;
}

/** The commit a published test build was made from, out of its notes. */
export const builtFrom = (notes: string): string | null => /Built from \S+\/commit\/([0-9a-f]{40})/.exec(notes)?.[1] ?? null;

/** Asked before anything is built: everyone can read what a public build was made of. */
export function readyToPublish(besides: readonly string[] = []): void {
  const dirty = git('diff', '--name-only', 'HEAD')
    .split('\n')
    .filter(f => f && !NOT_OF_IT.has(f) && !besides.includes(f));
  if (dirty.length) throw new Error(`a test build on GitHub is of a commit, and these are not committed:\n${dirty.join('\n')}`);
  git('fetch', '-q', 'origin', 'main');
  if (spawnSync('git', ['merge-base', '--is-ancestor', 'HEAD', 'origin/main'], { cwd: ROOT }).status !== 0) {
    throw new Error('a test build on GitHub is of a commit everyone can read: push this one to main first');
  }
  run('gh', ['repo', 'view', TESTING_REPO, '--json', 'name']);
}

function gradleVersion(): string {
  return /versionName\s+"([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, 'android/app/build.gradle'), 'utf8'))![1]!;
}

function buildTool(name: string): string {
  const dir = path.join(process.env.ANDROID_HOME ?? path.join(os.homedir(), 'Library/Android/sdk'), 'build-tools');
  const newest = fs.readdirSync(dir).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).find(v => fs.existsSync(path.join(dir, v, name)));
  if (!newest) throw new Error(`no ${name} in ${dir}`);
  return path.join(dir, newest, name);
}

/** What was built is what was asked for, and signed as every APK on GitHub is. */
function check(name: string, code: number): void {
  const badge = run(buildTool('aapt'), ['dump', 'badging', APK]).split('\n')[0]!;
  for (const want of ["name='com.prayer_times'", `versionCode='${code}'`, `versionName='${name}'`]) {
    if (!badge.includes(want)) throw new Error(`the APK is not ${want}: ${badge}`);
  }
  const signed = run(buildTool('apksigner'), ['verify', '--print-certs', APK], { ...process.env, JAVA_HOME: process.env.JAVA_HOME ?? JDK });
  if (!signed.includes(RELEASE_CERT)) throw new Error('the APK is not signed with the release key: it would install over nobody’s Mihrab');
}

export function publishTesting(code: number, dry = false, besides: readonly string[] = []): string {
  readyToPublish(besides);
  const version = gradleVersion();
  const name = testingName(version, code);
  const sha = git('rev-parse', 'HEAD');
  console.log(`GitHub testing build ${name} of ${sha.slice(0, 9)}`);
  if (spawnSync('gh', ['release', 'view', name, '-R', TESTING_REPO], { cwd: ROOT }).status === 0) throw new Error(`${TESTING_REPO} already has ${name}`);

  const env = { ...process.env };
  delete env.NODE_ENV;
  env.JAVA_HOME ??= JDK;
  run(path.join(ROOT, 'android/gradlew'), ['-p', path.join(ROOT, 'android'), 'assembleGithubRelease', '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a', `-PinternalBuildNumber=${code}`, `-PinternalVersionName=${name}`, '--console=plain', '-q'], env);
  check(name, code);

  const last = spawnSync('gh', ['release', 'view', '-R', TESTING_REPO, '--json', 'body', '-q', '.body'], { cwd: ROOT, encoding: 'utf8' });
  const before = (last.status === 0 && builtFrom(last.stdout)) || git('describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*');
  const notes = testingNotes({ version, code, sha, changes: changelogAdded(git('diff', '-U0', `${before}..${sha}`, '--', 'CHANGELOG.md')) });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mihrab-testing-'));
  try {
    const apk = path.join(dir, `Mihrab-testing-${name}.apk`);
    const notesFile = path.join(dir, 'notes.md');
    fs.copyFileSync(APK, apk);
    fs.writeFileSync(notesFile, notes);
    if (dry) {
      console.log(`${notes}\ndry run: built and checked, nothing published`);
      return name;
    }
    const url = run('gh', ['release', 'create', name, apk, '-R', TESTING_REPO, '--title', `Mihrab ${version} (${code})`, '--notes-file', notesFile, '--latest']);
    console.log(`${name} is on the GitHub testing channel: ${url}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return name;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const code = Number(process.argv[2]);
  try {
    if (!Number.isInteger(code) || code <= 0) throw new Error('usage: github-testing.ts <build number> [--dry-run]');
    publishTesting(code, process.argv.includes('--dry-run'), ['android/play-internal-codes.txt']);
  } catch (e) {
    console.error(String(e));
    process.exit(1);
  }
}

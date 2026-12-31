#!/usr/bin/env node
// A release on Google Play through the Android Publisher API (docs/DISTRIBUTION.md §3).
//
//   node scripts/play-release.ts status
//       what each track holds now (read-only: the edit is deleted)
//   node scripts/play-release.ts publish [--track production] [--fraction 0.2] [--dry-run]
//       upload android/app/build/outputs/bundle/playRelease/app-play-release.aab,
//       put it on the track with the release notes of its versionCode
//       (fastlane/metadata/android/<locale>/changelogs/<code>.txt), validate, commit.
//       --dry-run validates and deletes the edit: nothing changes on Play.
//       A release goes to the internal testing track in the same edit, so a
//       phone that takes its builds from that track has the release the
//       moment it is published and not only once Google has reviewed it.
//   node scripts/play-release.ts internal [--dry-run]
//       an unreleased build of the working tree for the internal testing
//       track's testers (Play Console › Internal testing › Testers), with no
//       review. It picks the build number itself (the first after the shipped
//       one, after every one in android/play-internal-codes.txt and after
//       every one Play holds), builds the bundle with it, uploads, and writes
//       the number into that file: commit it, the release tool reads it to
//       step over the numbers spent here (docs/DISTRIBUTION.md §3).
//       The same commit and number then go to the testing channel on GitHub,
//       for Obtainium (scripts/github-testing.ts), so what is built is
//       committed and pushed first. --play-only leaves that one alone.
//
// The version is read from the bundle that is uploaded and must be the one
// build.gradle names — an edit that is not committed changes nothing, so
// every failure before the last line leaves Play as it was.
//
// The key is ~/.config/mihrab/play-service-account.json, never in the repo.
import { createRequire } from 'module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { playApi, PASSING } from './play-api.ts';
import { publishTesting, readyToPublish } from './github-testing.ts';
import type { WithImplicitCoercion } from 'node:buffer';
const require = createRequire(import.meta.url);

const PKG = 'com.prayer_times';
const ROOT = path.resolve(import.meta.dirname, '..');
const AAB = path.join(ROOT, 'android/app/build/outputs/bundle/playRelease/app-play-release.aab');
const NOTES = path.join(ROOT, 'fastlane/metadata/android');
const key = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/mihrab/play-service-account.json'), 'utf8'));

const b64: any = (o: WithImplicitCoercion<string>) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
async function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const claim = b64({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: key.token_uri, iat: now, exp: now + 3000 });
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(key.private_key).toString('base64url');
  const r = await fetch(key.token_uri, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${head}.${claim}.${sig}`,
  }).catch(e => {
    throw Object.assign(e, { passing: true });
  });
  const text = await r.text();
  const token = r.ok ? JSON.parse(text).access_token : undefined;
  if (!token) throw Object.assign(new Error(`no token: ${r.status} ${text.slice(0, 200)}`), { passing: PASSING.has(r.status) });
  return token;
}
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PKG}`;
const UP = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PKG}`;
const { call }: any = playApi({ signIn: token, fetch, base: API });

const argv = process.argv.slice(2);
const mode = argv[0];
const opt = (name: string) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const dry = argv.includes('--dry-run');

function gradleVersion() {
  const g = fs.readFileSync(path.join(ROOT, 'android/app/build.gradle'), 'utf8');
  return { code: Number(/versionCode\s+(\d+)/.exec(g)![1]), name: /versionName\s+"([^"]+)"/.exec(g)![1] };
}

function releaseNotes(code: number) {
  const notes = [];
  for (const locale of fs.readdirSync(NOTES)) {
    const file = path.join(NOTES, locale, 'changelogs', `${code}.txt`);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8').trim();
    if ([...text].length > 500) throw new Error(`${locale}: the release notes are ${[...text].length} characters; Play takes 500`);
    notes.push({ language: locale, text });
  }
  if (!notes.some(n => n.language === 'en-US')) throw new Error(`no en-US release notes for ${code}`);
  return notes;
}

const CODES = path.join(ROOT, 'android/play-internal-codes.txt');
const spentCodes = () =>
  fs.existsSync(CODES)
    ? fs
        .readFileSync(CODES, 'utf8')
        .split('\n')
        .map(line => /^(\d+)\b/.exec(line)?.[1])
        .filter(Boolean)
        .map(Number)
    : [];
const git: any = (args: string[]) => require('node:child_process').execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

const describe = (release: { userFraction: any; status: any; name: any; versionCodes: any; releaseNotes?: any; }) =>
  `${release.name ?? '?'} [${(release.versionCodes ?? []).join(', ')}] ${release.status}` +
  (release.userFraction != null ? ` ${Math.round(release.userFraction * 100)}%` : '');

const heldBy = (tracks: any[]) => tracks.flatMap((t) => (t.releases ?? []).flatMap((r: { versionCodes: any; }) => r.versionCodes ?? [])).map(Number);

async function upload(edit: any, code: number) {
  if (!fs.existsSync(AAB)) throw new Error(`no bundle at ${path.relative(ROOT, AAB)}`);
  console.log(`uploading ${path.relative(ROOT, AAB)} (${Math.round(fs.statSync(AAB).size / 1e6)} MB)…`);
  const bundle = await call('POST', `${UP}/edits/${edit}/bundles?uploadType=media`, fs.readFileSync(AAB), 'application/octet-stream', async () =>
    ((await call('GET', `${API}/edits/${edit}/bundles`)).bundles ?? []).find((b: { versionCode: any; }) => Number(b.versionCode) === code),
  );
  if (Number(bundle.versionCode) !== code) {
    throw new Error(`the bundle is versionCode ${bundle.versionCode}, and ${code} was wanted — build it again`);
  }
  console.log(`  Play read it as versionCode ${bundle.versionCode}`);
}

async function put(edit: any, track: string, release: any) {
  await call('PUT', `${API}/edits/${edit}/tracks/${track}`, { track, releases: [release] });
  console.log(`${track}: ${describe(release)}, notes in ${release.releaseNotes.map((n: { language: { language: any; }; }) => n.language).join(' ')}`);
}

/**
 * Did the commit whose answer was lost go through? An edit that can still be
 * read was not committed, and is left alone: opening another would discard
 * it. One that is gone was, if the track holds the build now.
 */
async function committed(edit: any, track: any, code: any) {
  const open = await call('GET', `${API}/edits/${edit}`).then(
    () => true,
    () => false,
  );
  if (open) return undefined;
  const look = (await call('POST', `${API}/edits`, {})).id;
  try {
    const held = await call('GET', `${API}/edits/${look}/tracks/${track}`);
    return heldBy([held]).includes(code) ? { id: 'answer lost, found on the track' } : undefined;
  } finally {
    await call('DELETE', `${API}/edits/${look}`).catch(() => undefined);
  }
}

/** Validate, then commit — or, on a dry run, delete the edit. Returns whether Play changed. */
async function finish(edit: any, track: string, code: number) {
  await call('POST', `${API}/edits/${edit}:validate`);
  console.log('validated');
  if (dry) {
    await call('DELETE', `${API}/edits/${edit}`);
    console.log('dry run; edit deleted, nothing changed on Play');
    return false;
  }
  const done = await call('POST', `${API}/edits/${edit}:commit`, undefined, undefined, () => committed(edit, track, code));
  console.log(`committed (edit ${done.id})`);
  return true;
}

async function publish(edit: any, tracks: any) {
  const track = opt('--track') ?? 'production';
  if (track === 'internal') throw new Error('an internal build takes a build number of its own: node scripts/play-release.ts internal');
  const fraction = opt('--fraction') ? Number(opt('--fraction')) : null;
  if (fraction != null && !(fraction > 0 && fraction < 1)) throw new Error('--fraction is between 0 and 1');
  const want = gradleVersion();
  const notes = releaseNotes(want.code);
  if (heldBy(tracks).includes(want.code)) throw new Error(`Play already holds versionCode ${want.code}`);
  await upload(edit, want.code);
  // As the Console names them: "2.40.0 (303)".
  const release = { name: `${want.name} (${want.code})`, versionCodes: [String(want.code)], releaseNotes: notes };
  await put(edit, track, {
    ...release,
    status: fraction == null ? 'completed' : 'inProgress',
    ...(fraction == null ? {} : { userFraction: fraction }),
  });
  // And to the testers, whole and at once: a phone on the internal track
  // must not sit on a test build while everyone else has the release.
  if (track === 'production') await put(edit, 'internal', { ...release, status: 'completed' });
  if (await finish(edit, track, want.code)) console.log(`${want.name} (${want.code}) is with Google for review on ${track}`);
}

async function internal(edit: any, tracks: any) {
  const both = !dry && !argv.includes('--play-only');
  if (both) readyToPublish();
  const shipped = gradleVersion();
  const code = Math.max(shipped.code, ...spentCodes(), ...heldBy(tracks)) + 1;
  const sha = git(['rev-parse', '--short', 'HEAD']);
  const dirty = git(['status', '--porcelain', '--untracked-files=no']) !== '';
  console.log(`internal build ${shipped.name} (${code}) of ${sha}${dirty ? ' + uncommitted changes' : ''}`);
  // The edit is not held open across the build: open a fresh one after it.
  await call('DELETE', `${API}/edits/${edit}`);

  const env = { ...process.env };
  delete env.NODE_ENV;
  env.JAVA_HOME ??= '/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home';
  const engine = require('node:child_process').spawnSync(path.join(ROOT, 'tools/ort-reduced/build.sh'), ['--if-older'], { cwd: ROOT, env, stdio: 'inherit' });
  if (engine.status !== 0) throw new Error('the small speech engine did not build (tools/ort-reduced/build.sh)');
  const built = require('node:child_process').spawnSync(
    path.join(ROOT, 'android/gradlew'),
    ['-p', path.join(ROOT, 'android'), 'bundlePlayRelease', `-PinternalBuildNumber=${code}`, '--console=plain', '-q'],
    { cwd: ROOT, env, stdio: 'inherit' },
  );
  if (built.status !== 0) throw new Error(`the bundle did not build (gradle exit ${built.status})`);

  const next = (await call('POST', `${API}/edits`, {})).id;
  try {
    await upload(next, code);
    const text = `Internal test build of ${sha}${dirty ? ' with uncommitted changes' : ''}: ${git(['log', '-1', '--format=%s'])}`;
    await put(next, 'internal', {
      name: `${shipped.name} (${code}) internal ${sha}`,
      versionCodes: [String(code)],
      status: 'completed',
      releaseNotes: [{ language: 'en-US', text: [...text].slice(0, 500).join('') }],
    });
    if (!(await finish(next, 'internal', code))) return;
  } catch (e) {
    await call('DELETE', `${API}/edits/${next}`).catch(() => undefined);
    throw e;
  }
  fs.appendFileSync(CODES, `${code} ${new Date().toISOString().slice(0, 10)} ${sha}\n`);
  console.log(`${shipped.name} (${code}) is on the internal track, with no review.`);
  console.log(`${path.relative(ROOT, CODES)} has the number: commit it, so the next release steps over it.`);
  if (!both) return;
  try {
    // The line just added to the list of numbers is of this build, and not in it.
    publishTesting(code, false, [path.relative(ROOT, CODES)]);
  } catch (e) {
    throw new Error(`Play has the build, and the GitHub testing channel does not: ${String(e)}\nagain, once that is put right: node scripts/github-testing.ts ${code}`);
  }
}

async function main() {
  if (!['status', 'publish', 'internal'].includes(mode)) throw new Error('usage: play-release.ts status | publish [--track T] [--fraction F] [--dry-run] | internal [--dry-run] [--play-only]');
  const edit = (await call('POST', `${API}/edits`, {})).id;
  try {
    const tracks = (await call('GET', `${API}/edits/${edit}/tracks`)).tracks ?? [];
    for (const t of tracks) console.log(`${t.track}: ${(t.releases ?? []).map(describe).join(' | ') || '(empty)'}`);
    if (mode === 'status') {
      await call('DELETE', `${API}/edits/${edit}`);
      console.log('read only; edit deleted');
    } else if (mode === 'publish') {
      await publish(edit, tracks);
    } else {
      await internal(edit, tracks);
    }
  } catch (e) {
    console.error(String(e));
    await call('DELETE', `${API}/edits/${edit}`).catch(() => undefined);
    process.exit(1);
  }
}

main().catch(e => {
  console.error(String(e));
  process.exit(1);
});

#!/usr/bin/env node
// A release on Google Play through the Android Publisher API (docs/DISTRIBUTION.md §3).
//
//   node scripts/play-release.js status
//       what each track holds now (read-only: the edit is deleted)
//   node scripts/play-release.js publish [--track production] [--fraction 0.2] [--dry-run]
//       upload android/app/build/outputs/bundle/playRelease/app-play-release.aab,
//       put it on the track with the release notes of its versionCode
//       (fastlane/metadata/android/<locale>/changelogs/<code>.txt), validate, commit.
//       --dry-run validates and deletes the edit: nothing changes on Play.
//   node scripts/play-release.js publish --track internal
//       the same bundle to the internal testing track: an unreleased build for
//       the testers on its list (Play Console › Internal testing › Testers),
//       with no review. It needs a versionCode Play has not seen, and the
//       release that follows must take a later one still: Play never takes a
//       code twice (docs/DISTRIBUTION.md §3, "Internal testing"). No release
//       notes are needed: without a changelog file for the code, the note says
//       which commit it is.
//
// The version is read from the bundle that is uploaded and must be the one
// build.gradle names — an edit that is not committed changes nothing, so
// every failure before the last line leaves Play as it was.
//
// The key is ~/.config/mihrab/play-service-account.json, never in the repo.
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PKG = 'com.prayer_times';
const ROOT = path.resolve(__dirname, '..');
const AAB = path.join(ROOT, 'android/app/build/outputs/bundle/playRelease/app-play-release.aab');
const NOTES = path.join(ROOT, 'fastlane/metadata/android');
const key = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/mihrab/play-service-account.json'), 'utf8'));

const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
async function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const claim = b64({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: key.token_uri, iat: now, exp: now + 3000 });
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(key.private_key).toString('base64url');
  const r = await fetch(key.token_uri, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${head}.${claim}.${sig}`,
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('no token: ' + JSON.stringify(j).slice(0, 200));
  return j.access_token;
}
let T = '';
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PKG}`;
const UP = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PKG}`;
async function call(method, url, body, type) {
  const r = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${T}`, ...(type ? { 'content-type': type } : body ? { 'content-type': 'application/json' } : {}) },
    body: body == null ? undefined : type ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(20 * 60_000),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${url.replace(API, '').replace(UP, '')} -> ${r.status} ${text.slice(0, 600)}`);
  return text ? JSON.parse(text) : {};
}

const argv = process.argv.slice(2);
const mode = argv[0];
const opt = name => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const dry = argv.includes('--dry-run');

function gradleVersion() {
  const g = fs.readFileSync(path.join(ROOT, 'android/app/build.gradle'), 'utf8');
  return { code: Number(/versionCode\s+(\d+)/.exec(g)[1]), name: /versionName\s+"([^"]+)"/.exec(g)[1] };
}

function releaseNotes(code) {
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

/** An internal build is not a release: its notes are the release's if they are written, else the commit it was built from. */
function internalNotes(code) {
  try {
    return releaseNotes(code);
  } catch {
    const git = args => require('node:child_process').execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
    const text = `Internal test build of ${git(['rev-parse', '--short', 'HEAD'])}: ${git(['log', '-1', '--format=%s'])}`;
    return [{ language: 'en-US', text: [...text].slice(0, 500).join('') }];
  }
}

const describe = release =>
  `${release.name ?? '?'} [${(release.versionCodes ?? []).join(', ')}] ${release.status}` +
  (release.userFraction != null ? ` ${Math.round(release.userFraction * 100)}%` : '');

async function main() {
  T = await token();
  const edit = (await call('POST', `${API}/edits`, {})).id;
  try {
    const tracks = (await call('GET', `${API}/edits/${edit}/tracks`)).tracks ?? [];
    for (const t of tracks) console.log(`${t.track}: ${(t.releases ?? []).map(describe).join(' | ') || '(empty)'}`);
    if (mode !== 'publish') {
      await call('DELETE', `${API}/edits/${edit}`);
      console.log('read only; edit deleted');
      process.exit(0);
    }

    const track = opt('--track') ?? 'production';
    const fraction = opt('--fraction') ? Number(opt('--fraction')) : null;
    if (fraction != null && !(fraction > 0 && fraction < 1)) throw new Error('--fraction is between 0 and 1');
    const want = gradleVersion();
    const notes = track === 'internal' ? internalNotes(want.code) : releaseNotes(want.code);
    if (!fs.existsSync(AAB)) throw new Error(`no bundle at ${path.relative(ROOT, AAB)}`);
    const held = tracks.flatMap(t => (t.releases ?? []).flatMap(r => r.versionCodes ?? [])).map(Number);
    if (held.includes(want.code)) throw new Error(`Play already holds versionCode ${want.code}`);

    console.log(`uploading ${path.relative(ROOT, AAB)} (${Math.round(fs.statSync(AAB).size / 1e6)} MB)…`);
    const bundle = await call('POST', `${UP}/edits/${edit}/bundles?uploadType=media`, fs.readFileSync(AAB), 'application/octet-stream');
    if (Number(bundle.versionCode) !== want.code) {
      throw new Error(`the bundle is versionCode ${bundle.versionCode}; build.gradle says ${want.code} — build it again`);
    }
    console.log(`  Play read it as versionCode ${bundle.versionCode}`);

    const release = {
      // As the Console names them: "2.40.0 (303)".
      name: `${want.name} (${want.code})${track === 'internal' ? ' internal' : ''}`,
      versionCodes: [String(want.code)],
      status: fraction == null ? 'completed' : 'inProgress',
      ...(fraction == null ? {} : { userFraction: fraction }),
      releaseNotes: notes,
    };
    await call('PUT', `${API}/edits/${edit}/tracks/${track}`, { track, releases: [release] });
    console.log(`${track}: ${describe(release)}, notes in ${notes.map(n => n.language).join(' ')}`);

    await call('POST', `${API}/edits/${edit}:validate`);
    console.log('validated');
    if (dry) {
      await call('DELETE', `${API}/edits/${edit}`);
      console.log('dry run; edit deleted, nothing changed on Play');
      process.exit(0);
    }
    const done = await call('POST', `${API}/edits/${edit}:commit`);
    console.log(
      track === 'internal'
        ? `committed (edit ${done.id}): ${want.name} (${want.code}) is on the internal track, with no review`
        : `committed (edit ${done.id}): ${want.name} (${want.code}) is with Google for review on ${track}`,
    );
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

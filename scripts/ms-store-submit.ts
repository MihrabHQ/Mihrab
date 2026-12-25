#!/usr/bin/env node
/*
 * Submits a release to the Microsoft Store, end to end, through the Partner
 * Center submission API (learn.microsoft.com/windows/uwp/monetize/
 * create-and-manage-submissions-using-windows-store-services):
 *
 *   1. drops a pending draft, if there is one (a submission made here
 *      replaces it; the Store holds one draft at a time);
 *   2. creates a submission from the live one, so the listing, pricing and
 *      age ratings carry over;
 *   3. marks the live packages for removal and adds the new .appx files;
 *   4. sets "What's new in this version" for each listing language that
 *      has release notes (release-notes/<lang>/<code>.txt, minus the lines
 *      for Android and iPhone, fitted to the Store's 1500 characters);
 *   5. uploads the packages, commits the submission for certification and
 *      waits until the Store has taken it.
 *
 *   node scripts/ms-store-submit.ts --dir <folder with the .appx files>
 *     [--root <checkout of the release tag>] [--code 295] [--dry-run]
 *   node scripts/ms-store-submit.ts --notes-out <folder> [--code 295]   # What's new files only
 *
 * Needs STORE_TENANT_ID, STORE_CLIENT_ID, STORE_CLIENT_SECRET (an Entra app
 * with the Manager role in Partner Center) and STORE_PRODUCT_ID. --dry-run
 * prints the notes it would set and stops before any call.
 */

import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const API = 'https://manage.devcenter.microsoft.com/v1.0/my';
const NOTES_LIMIT = 1500;
const ROOT = path.resolve(import.meta.dirname, '..');

// Lines about another platform, in the languages the notes are kept in —
// anywhere in the line, not only as its lead: "• Android widgets: …" and
// "… in the notification on Android" were left in 2.40.0's notes.
const OTHER_PLATFORM =
  /\b(Android|iPhone|iPad|iOS|macOS|Mac|Live Activity|F-Droid|Google Play|App Store)\b|أندرويد|آيفون|آيباد|ماك/;
// And what the desktop app does not have: the minimal layout is the phone's
// and the iPad's, a Library book that is a PDF is read in the phone's own
// PDF view.
const NOT_ON_DESKTOP = /\bMinimal\b|المبسّط|\bPDF\b/;

/** The notes of one language for the Windows app, at most `limit` chars. */
function storeNotes(text: string, limit = NOTES_LIMIT) {
  let bullets = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !OTHER_PLATFORM.test(l) && !NOT_ON_DESKTOP.test(l))
    .map((l) => l.replace(/\s*\(#\d+(?:,\s*#\d+)*\)/g, ''));
  const joined = () => bullets.join('\n');
  // Too long: the longest bullets keep their first sentence, one at a time.
  const firstSentence = (b: any) => {
    const m = b.match(/^(.+?[.!?؟。])\s/u);
    return m ? m[1] : b;
  };
  while (joined().length > limit) {
    let longest = -1;
    bullets.forEach((b, i) => {
      if (firstSentence(b) !== b && (longest < 0 || b.length > bullets[longest].length)) longest = i;
    });
    if (longest < 0) break;
    bullets[longest] = firstSentence(bullets[longest]);
  }
  // Still too long: the last bullets go.
  while (joined().length > limit && bullets.length > 1) bullets = bullets.slice(0, -1);
  return joined().slice(0, limit);
}

/** Listing language ("en-us", "sv", "ar-sa") → release-notes folder. */
function notesLang(listingLang: string) {
  const base = listingLang.toLowerCase().split('-')[0];
  return ['en', 'sv', 'ar'].includes(base) ? base : null;
}

function notesFor(listingLangs: string[], code: number, root = ROOT) {
  const out: any = {};
  for (const lang of listingLangs) {
    const folder = notesLang(lang);
    if (!folder) continue;
    const file = path.join(root, 'release-notes', folder, `${code}.txt`);
    if (fs.existsSync(file)) out[lang] = storeNotes(fs.readFileSync(file, 'utf8'));
  }
  return out;
}

/** The new submission's body: new packages in, old ones out, notes set. */
function prepareSubmission(submission: any, appxNames: any[], notes: { [s: string]: unknown; } | ArrayLike<unknown>) {
  const s = JSON.parse(JSON.stringify(submission));
  for (const p of s.applicationPackages ?? []) p.fileStatus = 'PendingDelete';
  s.applicationPackages = [
    ...(s.applicationPackages ?? []),
    ...appxNames.map((fileName) => ({ fileName, fileStatus: 'PendingUpload' })),
  ];
  for (const [lang, text] of Object.entries<any>(notes)) {
    if (s.listings?.[lang]?.baseListing) s.listings[lang].baseListing.releaseNotes = text;
  }
  return s;
}

function versionCode(root = ROOT) {
  const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
  const m = gradle.match(/versionCode\s+(\d+)/);
  if (!m) throw new Error('no versionCode in android/app/build.gradle');
  return Number(m[1]);
}

const sleep = (ms: number | undefined) => new Promise(r => setTimeout(r, ms));

async function token(env: { STORE_TENANT_ID: any; STORE_CLIENT_ID: any; STORE_CLIENT_SECRET: any; }, fetchImpl: { (input: RequestInfo | URL, init?: RequestInit): Promise<Response>; (input: string | URL | Request, init?: RequestInit): Promise<Response>; (input: string | Request, init?: RequestInit): Promise<Response>; (arg0: string, arg1: { method: string; headers: { 'Content-Type': string; }; body: string; }): any; }) {
  const res = await fetchImpl(`https://login.microsoftonline.com/${env.STORE_TENANT_ID}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: env.STORE_CLIENT_ID,
      client_secret: env.STORE_CLIENT_SECRET,
      resource: 'https://manage.devcenter.microsoft.com',
    }).toString(),
  });
  if (!res.ok) throw new Error(`sign-in failed: HTTP ${res.status} ${await res.text()}`);
  return (await res.json()).access_token;
}

async function submit({ env, dir, code, root = ROOT, fetchImpl = fetch, log = console.log, zip, pollMs = 30000, maxPolls = 120 }: any) {
  const appx = fs.readdirSync(dir).filter(f => /\.(appx|msix)$/i.test(f)).sort();
  if (appx.length === 0) throw new Error(`no .appx in ${dir}`);
  const auth = await token(env, fetchImpl);
  const call: any = async (method: string, url: string, body: undefined) => {
    const res = await fetchImpl(`${API}${url}`, {
      method,
      headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${url}: HTTP ${res.status} ${text}`);
    return text ? JSON.parse(text) : null;
  };
  const app = `/applications/${env.STORE_PRODUCT_ID}`;

  const info = await call('GET', app);
  const pending = info.pendingApplicationSubmission?.id;
  if (pending) {
    log(`dropping the pending draft ${pending}`);
    await call('DELETE', `${app}/submissions/${pending}`);
  }
  const created = await call('POST', `${app}/submissions`);
  log(`submission ${created.id}`);
  const notes = notesFor(Object.keys(created.listings ?? {}), code, root);
  for (const [lang, text] of Object.entries<any>(notes)) log(`what's new, ${lang}: ${text.length} characters`);
  const body = prepareSubmission(created, appx, notes);
  await call('PUT', `${app}/submissions/${created.id}`, body);

  const archive = zip(dir, appx);
  log(`uploading ${appx.join(', ')} (${(fs.statSync(archive).size / 1e6).toFixed(0)} MB)`);
  const up = await fetchImpl(created.fileUploadUrl.replace(/\+/g, '%2B'), {
    method: 'PUT',
    headers: { 'x-ms-blob-type': 'BlockBlob' },
    body: fs.readFileSync(archive),
  });
  if (!up.ok) throw new Error(`package upload failed: HTTP ${up.status} ${await up.text()}`);

  await call('POST', `${app}/submissions/${created.id}/commit`);
  for (let i = 0; i < maxPolls; i++) {
    const st = await call('GET', `${app}/submissions/${created.id}/status`);
    if (st.status !== 'CommitStarted') {
      if (st.status === 'CommitFailed') {
        throw new Error(`the Store refused the submission: ${JSON.stringify(st.statusDetails?.errors ?? st.statusDetails)}`);
      }
      log(`committed — ${st.status}; live once it passes certification`);
      return { id: created.id, status: st.status };
    }
    await sleep(pollMs);
  }
  throw new Error('the commit did not finish in time; see Partner Center');
}

function zipWithCli(dir: string, files: any[]) {
  const out = path.join(dir, 'store-upload.zip');
  if (fs.existsSync(out)) fs.unlinkSync(out);
  execFileSync('zip', ['-0', '-j', '-q', out, ...files.map((f) => path.join(dir, f))]);
  return out;
}

async function main(argv: string | string[]) {
  const arg = (name: string) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const dir = arg('--dir');
  const notesOut = arg('--notes-out');
  if (!dir && !notesOut) throw new Error('usage: ms-store-submit.ts --dir <folder> [--root <release checkout>] [--code N] [--dry-run] | --notes-out <folder> [--code N]');
  const root = path.resolve(arg('--root') ?? ROOT);
  const code = Number(arg('--code') ?? versionCode(root));
  if (notesOut) {
    // The "What's new in this version" text, one file per language, for a
    // hand upload in Partner Center → Store listings.
    fs.mkdirSync(notesOut, { recursive: true });
    for (const [lang, text] of Object.entries<any>(notesFor(['en-us', 'sv', 'ar'], code, root))) {
      const file = path.join(notesOut, `whats-new-${notesLang(lang)}.txt`);
      fs.writeFileSync(file, `${text}\n`);
      console.log(`${file} (${text.length} characters)`);
    }
    return;
  }
  if (argv.includes('--dry-run')) {
    for (const [lang, text] of Object.entries<any>(notesFor(['en-us', 'sv', 'ar'], code, root))) {
      console.log(`--- ${lang} (${text.length})\n${text}`);
    }
    return;
  }
  const env = process.env;
  const missing = ['STORE_TENANT_ID', 'STORE_CLIENT_ID', 'STORE_CLIENT_SECRET', 'STORE_PRODUCT_ID'].filter(k => !env[k]);
  if (missing.length) throw new Error(`missing ${missing.join(', ')}`);
  await submit({ env, dir, code, root, zip: zipWithCli });
}

if (process.argv[1] === import.meta.filename) {
  main(process.argv.slice(2)).catch(e => {
    console.error(e.message);
    process.exit(1);
  });
}

export { storeNotes, notesLang, notesFor, prepareSubmission, submit, versionCode };

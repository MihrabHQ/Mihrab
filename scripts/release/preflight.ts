/**
 * PHASE 1 — PREFLIGHT. Nothing is written. Everything that can say no says
 * it here, while stopping costs nothing but the time already spent.
 *
 * The port of release.sh from "Preflight" to "What this ships". Every gate
 * is its own function over a `Ctx`, in order.
 * Ids are the inventory's (P1–P12) in docs/rewrite-plan.md.
 *
 * THE ONE RULE the whole release is built around: everything that can fail
 * happens BEFORE anything that cannot be undone.
 */
import { resolveCatalystToolchain } from './toolchain.ts';
import type { Ctx } from './common.ts';
import {
  PLAY_LOCALES,
  PLAY_NOTE_LIMIT,
  charCount,
  flag,
  gh,
  git,
  INTERNAL_CODES,
  gradleCode,
  gradleVersion,
  has,
  nextCode,
  row3,
  shown,
  tapPath,
} from './common.ts';
import { Asc, AscExit } from './asc.ts';
import { APP_STORE_NOTE_LIMIT, LOCALES, NOT_ANDROID, NOT_APPLE, OTHER_PLATFORM, forAppStore, iosNote } from './appstoreMetadata.ts';
import { ReleaseStop } from './report.ts';
import { neverStarted, type Job } from '../ci/runner-retry.ts';
import * as xc from './xcodeCloud.ts';

export interface Release {
  version: string;
  tag: string;
  oldVersion: string;
  oldCode: number;
  code: number;
}

export const GRADLE = 'android/app/build.gradle';
export const PBXPROJ = 'ios/PrayerApp.xcodeproj/project.pbxproj';
export const JOURNAL = 'docs/release-log.md';
export const ATTEMPTS = '.release-attempts.log';

// The files that ARE the release cycle. A release that changes one of
// these is a release that changed how releasing works, and the next person
// through deserves to know what it taught you. NOT fastlane/ — those are
// the release NOTES, which change every time by definition, and a signal
// that is always on is not a signal.
export const CYCLE_PATHS = [
  'scripts/release.sh',
  'scripts/verify-release.sh',
  'scripts/build-catalyst.sh',
  'scripts/build-ios-appstore.sh',
  'scripts/sync-version.ts',
  'scripts/xcode-cloud.py',
  'scripts/release',
  '.github/workflows',
  'docs/DISTRIBUTION.md',
];

export function readRelease(ctx: Ctx, version: string): Release {
  const gradle = ctx.io.fs.readText(`${ctx.root}/${GRADLE}`);
  const oldCode = gradleCode(gradle);
  const internal = `${ctx.root}/${INTERNAL_CODES}`;
  return {
    version,
    tag: `v${version}`,
    oldVersion: gradleVersion(gradle),
    oldCode,
    code: nextCode(oldCode, ctx.io.fs.isFile(internal) ? ctx.io.fs.readText(internal) : ''),
  };
}

export const VERSION_RE = /^[0-9]+\.[0-9]+\.[0-9]+$/;

// ── --unreleased ──────────────────────────────────────────────────────
//
// The question that went unasked for days at a time. A fix that is merged
// and not shipped is, from the outside, a fix that was never made.
export async function showUnreleased(ctx: Ctx): Promise<void> {
  const r = ctx.report;
  await git(ctx, ['fetch', '--quiet', '--tags', 'origin']);
  const last = (await git(ctx, ['describe', '--tags', '--abbrev=0', '--match', 'v*'])).stdout.trim();
  if (!last) {
    r.bold('No release tag found — everything on main is unreleased.');
    return;
  }
  const count = await git(ctx, ['rev-list', '--count', `${last}..main`]);
  const n = count.code === 0 ? count.stdout.trim() : '0';
  if (n === '0') {
    r.bold(`main is ${last}. Nothing unreleased.`);
    return;
  }
  r.bold(`${n} commit(s) on main since ${last} — released to nobody:`);
  const log = await git(ctx, ['log', '--oneline', '--no-decorate', `${last}..main`]);
  for (const line of log.stdout.split('\n').filter(Boolean)) r.say(`  ${line}`);
  // The version in the tree, NOT the shipped one — they differ exactly
  // when a bump is sitting uncommitted, which is worth seeing.
  const gradle = ctx.io.fs.readText(`${ctx.root}/${GRADLE}`);
  r.say(`\nLast tag ${last}.  Working tree says ${gradleVersion(gradle)} (${gradleCode(gradle)}).`);
}

// ── P1 ────────────────────────────────────────────────────────────────
export async function toolsPresent(ctx: Ctx): Promise<void> {
  for (const tool of ['gh', 'git', 'node', 'python3']) {
    const r = await ctx.io.exec.run('/bin/sh', ['-c', `command -v ${tool}`]);
    if (r.code !== 0) ctx.report.stop('P1', `${tool} is not installed`);
  }
  ctx.report.ok('P1', 'tools present');
}

// ── P2 — A WORKING XCODE FOR THE MAC, ASKED FOR IN PREFLIGHT ──────────
//
// 2.22.0 found out it had none at the Catalyst step, after the whole
// Android build — five minutes spent to learn something knowable in one
// second, and a stamped tree to revert. Any Xcode that runs will do since
// the Mac left its Xcode 26 pin (2026-09-29), or the one
// CATALYST_DEVELOPER_DIR names.
export async function catalystToolchain(ctx: Ctx): Promise<void> {
  if (flag(ctx, 'SKIP_CATALYST')) return;
  const t = await resolveCatalystToolchain(ctx);
  if (!t.ok) {
    for (const l of t.lines) ctx.report.sayErr(`    ${l}`);
    ctx.report.stop('P2', 'no working Xcode for the Catalyst build — see above');
  }
  ctx.report.ok('P2', t.lines[0].replace(/^▸ /, ''));
}

// ── P3 ────────────────────────────────────────────────────────────────
// Files a build rewrites with nothing of anyone's in them. `pod install`
// reorders the privacy manifest on every run, and it stopped 2.28.1 and
// others as a "tracked change"; the committed copy is the right one, so it
// is put back rather than reported.
export const BUILD_NOISE = ['ios/PrayerApp/PrivacyInfo.xcprivacy'];

export async function onMainAndClean(ctx: Ctx): Promise<void> {
  const branch = (await git(ctx, ['rev-parse', '--abbrev-ref', 'HEAD'])).stdout.trim();
  if (branch !== 'main') ctx.report.stop('P3', 'not on main');
  const noisy = (await git(ctx, ['diff', '--name-only', 'HEAD', '--', ...BUILD_NOISE])).stdout.split('\n').filter(Boolean);
  if (noisy.length) {
    await git(ctx, ['checkout', 'HEAD', '--', ...noisy]);
    ctx.report.ok('P3', `put back what a build rewrites: ${noisy.join(', ')}`);
  }
  // Untracked files are the author's business; STAGED or MODIFIED tracked
  // files are not, because the release commit would sweep them up.
  const status = (await git(ctx, ['status', '--porcelain', '--untracked-files=no'])).stdout;
  if (status.trim()) {
    const short = (await git(ctx, ['status', '--short', '--untracked-files=no'])).stdout;
    for (const l of short.split('\n').filter(Boolean)) ctx.report.say(`    ${l}`);
    ctx.report.stop('P3', 'working tree has tracked changes — commit or stash them first');
  }
  ctx.report.ok('P3', 'on main, tracked files clean');
}

// ── P13 ───────────────────────────────────────────────────────────────
// The app's methods and correction lists are copies of mihrab-methods'
// (scripts/sync-methods.ts). A release cut from a checkout of it that is
// behind ships a revision the certification has already moved past, and
// every phone on it says "update" until the next release — "The app's
// sources" failing on Bulgaria's revision 2, 8 December 2026. Nothing is
// pulled or written there.
export async function methodsAreCurrent(ctx: Ctx): Promise<void> {
  const tree = `${ctx.root}/../mihrab-methods`;
  if (!ctx.io.fs.exists(`${tree}/.git`)) {
    ctx.report.warn('P13', 'no ../mihrab-methods checkout: the methods were not checked against it');
    return;
  }
  if ((await git(ctx, ['fetch', '--quiet', 'origin', 'main'], { cwd: tree })).code !== 0) {
    ctx.report.stop('P13', "cannot reach mihrab-methods' origin to check the methods are current");
  }
  if ((await git(ctx, ['rev-list', 'HEAD..origin/main'], { cwd: tree })).stdout.trim()) {
    ctx.report.stop('P13', '../mihrab-methods is behind its origin — pull it, then: node scripts/sync-methods.ts (and commit what it changes)');
  }
  const same = await ctx.io.exec.run('node', [`${ctx.root}/scripts/sync-methods.ts`, '--check'], { cwd: ctx.root });
  if (same.code !== 0) {
    ctx.report.stop('P13', "the app's methods or lists differ from ../mihrab-methods — run node scripts/sync-methods.ts and commit");
  }
  ctx.report.ok('P13', "methods and correction lists match mihrab-methods' main");
}

// ── P4 ────────────────────────────────────────────────────────────────
// The dataset bot pushes on its own schedule; 2.19.0, 2.21.0, 2.24.0 and
// 2.27.0 each stopped here once, correctly. Fetch and pull BEFORE starting.
export async function notBehindOrigin(ctx: Ctx): Promise<void> {
  const reached = await shown(ctx, git(ctx, ['fetch', '--quiet', 'origin']));
  if (reached.code !== 0) ctx.report.stop('P4', 'cannot reach origin');
  const behind = await git(ctx, ['rev-list', 'main..origin/main']);
  if (behind.code === 0 && behind.stdout.trim()) {
    // The commonest stop of all (twelve times): the dataset bots push on
    // their own schedule. A main that is only BEHIND — nothing of its own
    // that origin lacks, nothing uncommitted — is fast-forwarded here;
    // anything else is still the person's to sort out.
    const ahead = (await git(ctx, ['rev-list', 'origin/main..main'])).stdout.trim();
    const dirty = (await git(ctx, ['status', '--porcelain', '--untracked-files=no'])).stdout.trim();
    const branch = (await git(ctx, ['rev-parse', '--abbrev-ref', 'HEAD'])).stdout.trim();
    if (ahead || dirty || branch !== 'main') {
      ctx.report.stop('P4', 'origin/main has commits main does not — pull first');
    }
    const n = behind.stdout.trim().split('\n').length;
    const moved = (await git(ctx, ['diff', '--name-only', 'main', 'origin/main', '--', GRADLE])).stdout.trim();
    if ((await shown(ctx, git(ctx, ['merge', '--ff-only', '-q', 'origin/main']))).code !== 0) {
      ctx.report.stop('P4', 'origin/main has commits main does not, and fast-forwarding failed — pull first');
    }
    // The version was read from the old main; if origin moved it, this run
    // is working from a stale number.
    if (moved) ctx.report.stop('P4', `main was brought up to date and ${GRADLE} changed with it — run the release again`);
    ctx.report.ok('P4', `main brought up to date with origin (${n} commit${n === 1 ? '' : 's'})`);
    return;
  }
  ctx.report.ok('P4', 'main is not behind origin');
}

// ── P5 ────────────────────────────────────────────────────────────────
// A pushed tag is never moved in this project, so a tag that already
// exists is a hard stop rather than something to force past. Captured,
// then tested: the shell's pipe into `grep -q` once read "found" as "not
// found" (see `has`).
export async function tagFree(ctx: Ctx, rel: Release): Promise<void> {
  if ((await git(ctx, ['rev-parse', rel.tag])).code === 0) {
    ctx.report.stop('P5', `tag ${rel.tag} already exists locally`);
  }
  const remote = (await git(ctx, ['ls-remote', '--tags', 'origin', `refs/tags/${rel.tag}`])).stdout;
  if (has(remote, rel.tag)) {
    ctx.report.stop('P5', `tag ${rel.tag} already exists on origin — pick the next version`);
  }
  ctx.report.ok('P5', `${rel.tag} is free`);
}

// ── P6 ────────────────────────────────────────────────────────────────
export function versionMoves(ctx: Ctx, rel: Release): void {
  if (rel.version === rel.oldVersion) ctx.report.stop('P6', `version is already ${rel.version}`);
  ctx.report.ok('P6', `version moves ${rel.oldVersion} → ${rel.version}`);
}

// ── P7 ────────────────────────────────────────────────────────────────
// Play's limit, checked BEFORE the tag rather than after. 2.13.0 went out
// with all three locales over it and the gate caught it only once the
// release was already public; 2.26.0 stopped here on a Swedish note of 503
// characters where the English fitted — count the longest language.
export function playNotes(ctx: Ctx, rel: Release): void {
  for (const loc of PLAY_LOCALES) {
    const note = `${ctx.root}/fastlane/metadata/android/${loc}/changelogs/${rel.code}.txt`;
    if (!ctx.io.fs.isFile(note)) {
      ctx.report.stop('P7', `missing release notes: ${loc}/changelogs/${rel.code}.txt`);
    }
    const chars = charCount(ctx.io.fs.readText(note));
    if (chars > PLAY_NOTE_LIMIT) {
      ctx.report.stop(
        'P7',
        `${loc}/changelogs/${rel.code}.txt is ${chars} characters — Play's limit is ${PLAY_NOTE_LIMIT}`,
      );
    }
    ctx.report.ok('P7', `release notes for ${loc} (${chars} chars)`);
  }
}

// ── P7c — EACH STORE'S WHAT'S NEW IS ABOUT ITS OWN PLATFORM ───────────
// The release sends Play its notes and submits the App Store version for
// review itself, so this is the last reading either gets.
//
// Play's What's New is for the people on Android (F-Droid prints the same
// file): a line about the iPhone or the Mac is noise to them and a reason
// for a reviewer to turn the release back, as App Review did with the
// reverse (2.38.3).
//
// The App Store's is its own note where one is written
// (fastlane/metadata/ios/<locale>/changelogs/<code>.txt), else Play's with
// its lines about Android left out — and it names no platform but Apple's
// (guideline 2.3.10). A note of its own that names one is a stop rather
// than a line quietly dropped: it was written for this store, so it is a
// mistake.
export function storeNotes(ctx: Ctx, rel: Release): void {
  const fs = ctx.io.fs;
  for (const loc of PLAY_LOCALES) {
    const note = `${ctx.root}/fastlane/metadata/android/${loc}/changelogs/${rel.code}.txt`;
    if (!fs.isFile(note)) continue; // P7 has said so already.
    const other = NOT_ANDROID.exec(fs.readText(note)) ?? NOT_APPLE.exec(fs.readText(note));
    if (other) {
      ctx.report.stop(
        'P7',
        `${loc}/changelogs/${rel.code}.txt names "${other[0]}" — Play's What's New is about Android alone; ` +
          `a line for the iPhone goes in the App Store's own note (fastlane/metadata/ios/<locale>/changelogs/${rel.code}.txt)`,
      );
    }
  }
  let own = 0;
  for (const loc of Object.keys(LOCALES)) {
    const f = iosNote(ctx.root, loc, rel.code);
    if (!fs.isFile(f)) continue;
    own++;
    const where = `ios/${loc}/changelogs/${rel.code}.txt`;
    const text = fs.readText(f);
    const other = OTHER_PLATFORM.exec(text) ?? NOT_APPLE.exec(text);
    if (other) ctx.report.stop('P7', `${where} names "${other[0]}" — the App Store's What's New names no other platform`);
    if (!text.trim()) ctx.report.stop('P7', `${where} is empty`);
    // App Store Connect refuses the whole listing for one of these, and by
    // then the release is public (3.0.0, `INVALID_CHARACTERS`).
    const refused = /[✕✖✗✘✓✔]/u.exec(text);
    if (refused) ctx.report.stop('P7', `${where} has "${refused[0]}", which App Store Connect does not take — say it in words`);
    const chars = charCount(text);
    if (chars > APP_STORE_NOTE_LIMIT) {
      ctx.report.stop('P7', `${where} is ${chars} characters — the App Store's limit is ${APP_STORE_NOTE_LIMIT}`);
    }
  }
  // What English readers of the App Store will be shown, worked out the way
  // the metadata step does: empty is refused by Apple on an update.
  const english = [iosNote(ctx.root, 'en-US', rel.code), `${ctx.root}/fastlane/metadata/android/en-US/changelogs/${rel.code}.txt`].find(f => fs.isFile(f));
  if (!english) return; // P7 has said so already.
  try {
    forAppStore(fs.readText(english), english.slice(ctx.root.length + 1));
  } catch (e) {
    if (!(e instanceof AscExit)) throw e;
    ctx.report.stop('P7', e.message);
  }
  ctx.report.ok('P7', own ? `App Store What's New: its own note in ${own} language${own === 1 ? '' : 's'}, Play's for the rest` : "App Store What's New: Play's notes, with the lines about Android left out");
}

// ── P7b — THE IN-APP NOTE ─────────────────────────────────────────────
// Play's 500 characters name the headline changes and leave the rest out,
// and the app's "What's new" was built from them alone — so for 77 releases
// a reader could not find most of what had changed. The app now reads
// release-notes/<locale>/<code>.txt first, with no length limit; English is
// the one a release cannot go without, because every language falls back
// to it. Swedish and Arabic fall back to their Play notes when missing.
export function appNotes(ctx: Ctx, rel: Release): void {
  const note = `${ctx.root}/release-notes/en/${rel.code}.txt`;
  if (!ctx.io.fs.isFile(note) || ctx.io.fs.readText(note).trim() === '') {
    ctx.report.stop('P7', `missing in-app release notes: release-notes/en/${rel.code}.txt`);
  }
  ctx.report.ok('P7', `in-app release notes for en`);
}

// ── P8 — THE CASK ─────────────────────────────────────────────────────
//
// The cask is the only code that runs when a Mac replaces the app: it is
// what stops the widgets freezing on upgrade (chronod) and, since
// 2026-08-29, what stops them being removed outright (pluginkit).
//
// The widget re-registration MUST run UNSANDBOXED. Homebrew 7's
// `postflight_steps` DSL runs its `run` step inside the install sandbox,
// where `pluginkit -a` fails and the extension is never registered —
// measured live 2026-09-14: every upgrading Mac lost its widgets. A bare
// "postflight" check passed `postflight_steps`, so the legacy `postflight
// do` block is REQUIRED by name and the steps form is rejected. Anchored
// at the line start, so a comment that merely mentions the words cannot
// trip either check.
export const POSTFLIGHT_STEPS = /^[ \t]*postflight_steps/m;
export const POSTFLIGHT_DO = /^[ \t]*postflight do/m;

export const caskRestartsChronod = (cask: string) =>
  POSTFLIGHT_DO.test(cask) && has(cask, 'chronod');

export function caskGate(ctx: Ctx, rel: Release): void {
  const tap = tapPath(ctx.home);
  if (flag(ctx, 'SKIP_CATALYST')) {
    ctx.report.warn('P8', 'SKIP_CATALYST=1 — no Mac build, no Mac asset, no cask bump');
    ctx.report.warn('P8', '  Mac users stay on whatever the cask says today; only Android and iOS move');
    return;
  }
  if (!ctx.io.fs.isFile(tap)) ctx.report.stop('P8', `cask not found at ${tap} — clone the tap before releasing`);
  const cask = ctx.io.fs.readText(tap);
  if (POSTFLIGHT_STEPS.test(cask)) {
    ctx.report.stop(
      'P8',
      `cask uses postflight_steps — its sandboxed run step cannot register the widget extension (pluginkit -a fails), so every Mac upgrading to ${rel.tag} LOSES its widgets. Keep the legacy 'postflight do' block. See docs/release/catalyst-widgets.md.`,
    );
  }
  if (!caskRestartsChronod(cask)) {
    ctx.report.stop('P8', `cask has no chronod postflight — Macs upgrading to ${rel.tag} would freeze their widgets`);
  }
  ctx.report.ok('P8', 'cask restarts chronod after install (legacy, unsandboxed postflight)');
  if (!has(cask, 'pluginkit')) {
    ctx.report.stop(
      'P8',
      `cask does not re-register the widget extension — Macs upgrading to ${rel.tag} would LOSE their widgets`,
    );
  }
  ctx.report.ok('P8', 'cask re-registers the widget extension');
}

// ── P9 — THE LAST RELEASE'S LESSON ─────────────────────────────────────
//
// A release that changed the cycle, or had to be restarted, leaves a
// `**Lesson:**` line unfilled. This was a gate — the next release would not
// start until it said something — and it stopped eight releases, every one
// of them a release that had done nothing wrong (2.21.1's own lesson: "it
// bills the wrong release"). The journal and the attempts log keep the
// evidence either way, so it is a reminder now. ANCHORED: the journal quotes the marker in its own
// header, so a substring test matched the documentation and would have
// blocked every release for ever. Only a whole line counts.
export const UNFILLED = '**Lesson:** _(unfilled)_';

/** The unfilled entry's lines (heading to marker), or null. */
export function unfilledLesson(journal: string): string[] | null {
  const lines = journal.split('\n');
  let marker = -1;
  lines.forEach((l, i) => {
    if (l === UNFILLED) marker = i;
  });
  if (marker < 0) return null;
  let head = 0;
  for (let i = 0; i <= marker; i++) if (lines[i].startsWith('## ')) head = i;
  return lines.slice(head, marker + 1);
}

export function lessonGate(ctx: Ctx): void {
  const file = `${ctx.root}/${JOURNAL}`;
  if (ctx.io.fs.isFile(file)) {
    const entry = unfilledLesson(ctx.io.fs.readText(file));
    if (entry) {
      ctx.report.warn('P9', "the last release's lesson is unwritten — fill in its '**Lesson:**' line in docs/release-log.md when you can");
      return;
    }
  }
  ctx.report.ok('P9', "the last release's lesson is written down");
}

// ── P10 — CI ON MAIN IS NOT ALREADY RED ───────────────────────────────
//
// Local jest and tsc are not CI: CI runs on a clean Linux checkout with a
// fresh install, and it is the copy everyone else reads. It went unasked
// long enough to hide four consecutive red builds (2.13.1 on). The LAST
// COMPLETED run, not the newest — the newest is usually in flight on the
// commit being released from, and "in progress" is not a verdict. No runs
// at all is a fresh clone, not a broken build.
export async function ciOnMain(ctx: Ctx): Promise<void> {
  const r = await gh(ctx, [
    'run', 'list', '--workflow=ci.yml', '--branch', 'main', '--status', 'completed', '--limit', '1',
    '--json', 'conclusion,displayTitle,url',
    '--jq', '.[0] // empty | "\\(.conclusion)|\\(.displayTitle)|\\(.url)"',
  ]);
  const row = r.code === 0 ? r.stdout.trim() : '';
  const [conclusion, title, url] = row3(row);
  if (conclusion === '' || conclusion === 'success') {
    ctx.report.ok('P10', `CI on main is ${conclusion || 'not reporting (no completed runs)'}`);
    return;
  }
  ctx.report.stop(
    'P10',
    `CI on main last concluded '${conclusion}' on "${title}" — fix it before releasing on top of it: ${url}`,
  );
}

// …and everything else on THIS commit. A push runs only the small check, so
// the release asks for the whole of it: release-checks.yml (all of CI,
// Android as F-Droid builds it, iOS, the Mac, desktop and web). It finds a run
// of it on this commit or starts one, and waits. F-Droid's bot builds
// whatever is tagged, and three pushes went out on a red F-Droid job before
// anyone read it (2026-11-28). Started before jest and asked for after it, so
// the two share the time.
const CHECKS = 'release-checks.yml';
type ChecksRun = { databaseId: number; status: string; conclusion: string; url: string };
type Checks = { state: 'green' | 'running' | 'none' } | { state: 'red'; url: string };

export async function releaseChecksOf(ctx: Ctx, sha: string): Promise<Checks> {
  const r = await gh(ctx, ['run', 'list', `--workflow=${CHECKS}`, '--commit', sha, '--limit', '10', '--json', 'databaseId,status,conclusion,url']);
  const runs = r.code === 0 ? (JSON.parse(r.stdout.trim() || '[]') as ChecksRun[]) : [];
  if (runs.some(x => x.conclusion === 'success')) return { state: 'green' };
  if (runs.some(x => x.status !== 'completed')) return { state: 'running' };
  // Newest first: one that failed is the answer until another is started.
  const last = runs.find(x => x.conclusion !== 'cancelled');
  if (!last) return { state: 'none' };
  // One GitHub had no machine for is no verdict: it is run again by itself
  // (scripts/ci/runner-retry.ts), and waited for.
  const v = await gh(ctx, ['run', 'view', String(last.databaseId), '--json', 'jobs']);
  const jobs = v.code === 0 ? (JSON.parse(v.stdout) as { jobs: Job[] }).jobs : [];
  return neverStarted(jobs) ? { state: 'running' } : { state: 'red', url: last.url };
}

/**
 * The commit released from, and those before it that differ from it by
 * nothing but the tables installed apps download (data/prayer-times/), which
 * no build contains. A data job writes them to main several times a day, and
 * each one asked for the hour of checks again (3.0.0).
 */
export const TABLES = 'data/prayer-times/';
export async function sameBuild(ctx: Ctx, sha: string): Promise<string[]> {
  const same = [sha];
  while (same.length < 10) {
    const at = same[same.length - 1] ?? sha;
    const files = (await git(ctx, ['diff', '--name-only', `${at}^`, at])).stdout.split('\n').filter(Boolean);
    if (!files.length || !files.every(f => f.startsWith(TABLES))) break;
    const before = (await git(ctx, ['rev-parse', `${at}^`])).stdout.trim();
    if (!before) break;
    same.push(before);
  }
  return same;
}

/** Green on any of them is green; one still running is waited for. */
async function releaseChecksFor(ctx: Ctx, sha: string): Promise<Checks> {
  const all: Checks[] = [];
  for (const s of await sameBuild(ctx, sha)) {
    const c = await releaseChecksOf(ctx, s);
    if (c.state === 'green') return c;
    all.push(c);
  }
  return all.find(c => c.state === 'running') ?? all.find(c => c.state === 'red') ?? { state: 'none' };
}

const startChecks = (ctx: Ctx) => gh(ctx, ['workflow', 'run', CHECKS, '--ref', 'main']);

export async function releaseChecksStarted(ctx: Ctx): Promise<void> {
  const sha = (await git(ctx, ['rev-parse', 'HEAD'])).stdout.trim();
  const now = await releaseChecksFor(ctx, sha);
  // Said now rather than after jest.
  if (now.state === 'red') ctx.report.stop('P10', checksFailed(sha, now.url));
  if (now.state !== 'none') return;
  if (ctx.dryRun) {
    ctx.report.warn('P10', `the release checks have not run on ${sha.slice(0, 7)} yet: the release would start them and wait`);
    return;
  }
  if ((await startChecks(ctx)).code !== 0) {
    ctx.report.stop('P10', `could not start the release checks — 'gh workflow run ${CHECKS} --ref main', and release once they are green`);
  }
  ctx.report.ok('P10', `the release checks are started on ${sha.slice(0, 7)}`);
}

const checksFailed = (sha: string, url: string) => `the release checks failed on ${sha.slice(0, 7)} — fix it first: ${url}`;

/** An hour as a rule; three, before a queue that does not move is called one. */
const CHECKS_WAIT_MINUTES = 180;

export async function releaseChecksGreen(ctx: Ctx): Promise<void> {
  if (ctx.dryRun) return;
  const sha = (await git(ctx, ['rev-parse', 'HEAD'])).stdout.trim();
  const short = sha.slice(0, 7);
  let restarted = false;
  let quiet = 0;
  for (let i = 0; i < CHECKS_WAIT_MINUTES; i++) {
    const c = await releaseChecksFor(ctx, sha);
    if (c.state === 'green') {
      ctx.report.ok('P10', `the release checks are green on ${short}: CI, Android, iOS, the Mac, desktop and web`);
      return;
    }
    if (c.state === 'red') ctx.report.stop('P10', checksFailed(sha, c.url));
    // One just started takes a moment to be listed; one that was cancelled
    // meanwhile is started again, once.
    if (c.state === 'none' && ++quiet >= 3 && !restarted) {
      restarted = true;
      await startChecks(ctx);
    }
    if (i === 0) ctx.report.say(`  waiting for the release checks of ${short}`);
    await ctx.io.clock.sleep(60_000);
  }
  ctx.report.stop('P10', `the release checks on ${short} have not finished in ${CHECKS_WAIT_MINUTES / 60} hours — read them, then release: gh run list --workflow=${CHECKS} --commit ${sha}`);
}

// ── P11 ───────────────────────────────────────────────────────────────
export const JEST_FAILED = "jest failed — run 'NODE_ENV=test npx jest'";
export const TSC_FAILED = "tsc failed — run 'npx tsc --noEmit'";

export async function tests(ctx: Ctx): Promise<void> {
  ctx.report.step('Tests');
  const jest = await ctx.io.exec.run('npx', ['jest', '--silent'], {
    cwd: ctx.root,
    env: { NODE_ENV: 'test' },
  });
  if (jest.code !== 0) ctx.report.stop('P11', JEST_FAILED);
  ctx.report.ok('P11', 'jest');
  const tsc = await ctx.io.exec.run('npx', ['tsc', '--noEmit'], { cwd: ctx.root });
  if (tsc.code !== 0) ctx.report.stop('P11', TSC_FAILED);
  ctx.report.ok('P11', 'tsc');
  // The React Compiler: what it compiles draws what the code as written
  // draws, and a build with it has been lived with. The second is said and
  // not held: what is compiled changes with most releases, so as a stop it
  // would wait a week for each (tools/compiler-soak.ts has why it is asked).
  const same = await ctx.io.exec.run('node', ['tools/compiler-differential.ts'], { cwd: ctx.root });
  if (same.code !== 0) ctx.report.stop('P11', "compiled and as written differ — run 'node tools/compiler-differential.ts'");
  ctx.report.ok('P11', 'compiled draws what the code as written draws');
  const lived = await ctx.io.exec.run('node', ['tools/compiler-soak.ts', '--check'], { cwd: ctx.root });
  if (lived.code !== 0) {
    const why = `${lived.stdout}\n${lived.stderr}`.split('\n').find(l => l.startsWith('✗')) ?? 'node tools/compiler-soak.ts --check';
    ctx.report.warn('P11', `the React Compiler: ${why.replace(/^✗ */, '')}`);
  }
}

// ── P14 ───────────────────────────────────────────────────────────────
// F-Droid's bot copies the last version's recipe for the next one, so a
// recipe that no longer fits fails there and nowhere else: 3.0.0 and 3.0.1
// never reached F-Droid. Said and not held: mending it takes a merge request
// with the new version in it, after the tag.
export async function fdroidRecipeFits(ctx: Ctx): Promise<void> {
  const fits = await ctx.io.exec.run('node', ['scripts/ci/fdroid-recipe.ts', '--upstream'], { cwd: ctx.root });
  if (fits.code === 0) {
    ctx.report.ok('P14', "F-Droid's recipe");
    return;
  }
  ctx.report.warn('P14', "F-Droid's recipe no longer fits the app: its bot's build of this version will fail");
  for (const l of fits.stdout.split('\n').filter(x => x.startsWith('✗'))) ctx.report.warn('P14', `  ${l.replace(/^✗ */, '')}`);
  ctx.report.warn('P14', '  after the tag, send it by hand: docs/DISTRIBUTION.md §2, "When the recipe has to change"');
}

// ── P12 ───────────────────────────────────────────────────────────────
// One workflow, started by a push to main. A second run started while one
// is live kills both ("An update has been initiated by another request"),
// which is how 2.12.0's iOS build was lost. Like the shell, a tool that
// cannot answer at all lets this pass: the question is "is one in flight",
// and no answer is not a yes.
//
// DECIDED FROM THE RUN'S STATE, not by searching the `runs` line for the
// words: that line ends with the commit message, so a commit titled
// "Show RUNNING state" read as a run in flight. The shell reads the
// state field of the line (`#N STATE/STATUS …`) for the same reason.
export async function xcodeCloudIdle(ctx: Ctx): Promise<void> {
  let live = false;
  let enabled: boolean | undefined;
  try {
    const x: xc.XcCtx = {
      asc: new Asc(ctx.io, ctx.home),
      io: ctx.io,
      root: ctx.root,
      say: () => undefined,
    };
    const data = await x.asc.call(
      `/v1/ciProducts/${await xc.product(x)}/buildRuns?limit=1&sort=-number`,
    );
    live = data.data.some(xc.isLive);
    enabled = await xc.workflowEnabled(x, await xc.defaultWorkflow(x, await xc.product(x)));
  } catch {
    // no answer; see above
  }
  if (live) {
    ctx.report.stop(
      'P12',
      'an Xcode Cloud run is already in flight — let it finish, or it and the release build will kill each other',
    );
  }
  ctx.report.ok('P12', 'no Xcode Cloud run in flight');
  // Asked here rather than found out after the push: a paused workflow
  // builds nothing, and the release then archives and uploads on this Mac.
  if (enabled !== undefined) {
    ctx.report.say(
      enabled
        ? '      Xcode Cloud is on: the push to main builds the App Store version'
        : '      Xcode Cloud is paused: the App Store version is archived and uploaded from this Mac',
    );
  }
}

/** Which of the shipping commits touched the cycle itself, since `base`. */
export async function cycleTouched(
  ctx: Ctx,
  paths: string[] = CYCLE_PATHS,
  head = 'HEAD',
): Promise<string> {
  const last = (
    await git(ctx, ['describe', '--tags', '--abbrev=0', '--match', 'v*', head])
  ).stdout.trim();
  if (!last) return '';
  const r = await git(ctx, ['diff', '--name-only', `${last}..${head}`, '--', ...paths]);
  return r.code === 0 ? r.stdout.trim() : '';
}

/**
 * Every stop the checks below found, together. Most aborted releases were
 * preparation — notes not written, a dirty tree, origin ahead, CI red — and
 * each was found one run at a time: 2.34.0 took four runs to learn four
 * things one run could have listed.
 */
export class PrepStop extends ReleaseStop {
  readonly reasons: string[];
  constructor(reasons: string[]) {
    super('prep', reasons.length === 1 ? reasons[0] : `${reasons.length} things to fix before releasing: ${reasons.join('; ')}`);
    this.reasons = reasons;
  }
}

/** Run each check; collect their stops rather than ending at the first. */
export async function gathered(ctx: Ctx, checks: Array<() => unknown>): Promise<void> {
  const reasons: string[] = [];
  for (const check of checks) {
    try {
      await check();
    } catch (e) {
      if (!(e instanceof ReleaseStop)) throw e;
      reasons.push(...(e instanceof PrepStop ? e.reasons : [e.message]));
    }
  }
  if (!reasons.length) return;
  if (reasons.length > 1) {
    ctx.report.say('');
    ctx.report.bold(`  ${reasons.length} things to fix, all of them before anything is built:`);
    for (const r of reasons) ctx.report.say(`    • ${r}`);
  }
  throw new PrepStop(reasons);
}

/**
 * The whole of phase 1. Returns the cycle files. The quick checks run
 * first and all of them run; the minutes of jest and tsc come last, and
 * only once everything quick has passed.
 */
export async function preflight(ctx: Ctx, rel: Release): Promise<string> {
  ctx.report.bold(`Releasing ${rel.oldVersion} (${rel.oldCode}) → ${rel.version} (${rel.code})`);
  ctx.report.step('Preflight');
  await toolsPresent(ctx);
  await catalystToolchain(ctx);
  await gathered(ctx, [
    () => onMainAndClean(ctx),
    () => notBehindOrigin(ctx),
    () => methodsAreCurrent(ctx),
    () => tagFree(ctx, rel),
    () => versionMoves(ctx, rel),
    () => playNotes(ctx, rel),
    () => appNotes(ctx, rel),
    () => storeNotes(ctx, rel),
    () => caskGate(ctx, rel),
    () => lessonGate(ctx),
    () => ciOnMain(ctx),
    () => xcodeCloudIdle(ctx),
  ]);
  await fdroidRecipeFits(ctx);
  await releaseChecksStarted(ctx);
  await tests(ctx);
  await releaseChecksGreen(ctx);

  ctx.report.step('What this ships');
  await showUnreleased(ctx);
  const touched = await cycleTouched(ctx);
  if (touched) {
    ctx.report.say('');
    ctx.report.bold('  This release CHANGES THE RELEASE CYCLE:');
    for (const f of touched.split('\n')) ctx.report.say(`    ${f}`);
    ctx.report.say('    → its journal entry will ask what that changed.');
  }
  return touched;
}

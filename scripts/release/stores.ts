/**
 * The two stores a person used to finish by hand: Google Play and the App
 * Store. Until 2026-12 the release ended with "Still yours to do": upload
 * the bundle in the Play Console, and press Submit in App Store Connect
 * once the build had processed. Both are API calls the repo already had
 * (scripts/play-release.ts, appstore-metadata, scripts/appstore-submit.py);
 * this runs them as part of the cut.
 *
 *   G1  BEFORE anything is public: Play is handed the bundle and asked
 *       whether it would take it (an edit, validated and deleted). A refusal
 *       here costs nothing; after the tag it is a release Play never gets.
 *   G2  after the release is out: the bundle to Play's production track
 *       (and its internal track), sent for review.
 *   G4  and to the testing channel on GitHub, which holds what the internal
 *       track holds: whoever takes test builds with Obtainium is not left
 *       on one behind the release. It decides nothing.
 *   G3  the App Store's listing and What's New written, the build waited
 *       for, and the version submitted for review. A version of the last
 *       release still waiting for review is replaced first, once this
 *       build is VALID (replacePending.ts). Play needs no such step: its
 *       publish replaces whatever production release is in review.
 *
 * G2 and G3 never stop the release: by then it is public everywhere else,
 * and a store that would not take it is a thing to retry, printed with the
 * command. They do decide the exit status.
 *
 *   SKIP_PLAY=1         nothing is sent to Play (G1 and G2)
 *   SKIP_APP_STORE=1    as before: no build, so nothing to submit
 *   NO_STORE_SUBMIT=1   build and upload as before, submit to neither store
 *   APP_STORE_WAIT_MIN  how long to wait for Apple to process the build (60)
 *   KEEP_PENDING=1      leave a version waiting for review where it is
 *
 * WHAT'S NEW is each store's own: Play's is about Android and names no
 * other platform, the App Store's names none but Apple's. Preflight (P7)
 * reads both before anything is built, because nobody reads them at a
 * console any more.
 */
import { flag, irreversible, type Ctx } from './common.ts';
import type { ExecResult } from './io.ts';
import type { Release } from './preflight.ts';
import type { IosState } from './publish.ts';
import { NOT_VALID_YET } from './replacePending.ts';
import { tsTool } from './self.ts';

export type PlayState = 'published' | 'failed' | 'skipped';
export type AppStoreState = 'submitted' | 'waiting' | 'failed' | 'skipped';
export interface Stores {
  play: PlayState;
  appStore: AppStoreState;
}

const OK: ExecResult = { code: 0, stdout: '', stderr: '' };
const lastLine = (res: ExecResult) => (res.stderr.trim() || res.stdout.trim()).split('\n').pop() ?? '';
const playScript = (ctx: Ctx) => `${ctx.root}/scripts/play-release.ts`;
const testingScript = (ctx: Ctx) => `${ctx.root}/scripts/github-testing.ts`;

// ── G1 ────────────────────────────────────────────────────────────────
// Play says no for reasons nothing on this Mac can see: a versionCode it
// already holds (an internal test build took it), a permission the service
// account lost, a declaration it wants filed first. Asked now, with the
// real bundle, while stopping is free.
export async function playValidates(ctx: Ctx, rel: Release): Promise<void> {
  const r = ctx.report;
  r.step('Google Play — would it take this bundle?');
  if (flag(ctx, 'SKIP_PLAY')) {
    r.ok('G1', 'skipped: SKIP_PLAY=1 — nothing is sent to Play');
    return;
  }
  const res = await ctx.io.exec.run('node', [playScript(ctx), 'publish', '--dry-run'], { cwd: ctx.root });
  if (res.code !== 0) {
    r.stop('G1', `Play would not take ${rel.version} (${rel.code}): ${lastLine(res)} — nothing is public yet (SKIP_PLAY=1 releases without Play)`);
  }
  r.ok('G1', `Play takes ${rel.version} (${rel.code}): uploaded, validated, and the edit deleted`);
}

// ── G2 ────────────────────────────────────────────────────────────────
async function play(ctx: Ctx, rel: Release): Promise<PlayState> {
  const r = ctx.report;
  r.step('Google Play');
  if (flag(ctx, 'SKIP_PLAY') || flag(ctx, 'NO_STORE_SUBMIT')) {
    r.ok('G2', `skipped: ${flag(ctx, 'SKIP_PLAY') ? 'SKIP_PLAY' : 'NO_STORE_SUBMIT'}=1 — the bundle was not sent to Play`);
    return 'skipped';
  }
  const res = await irreversible(
    ctx,
    'upload the bundle to Google Play and send it for review',
    () => ctx.io.exec.run('node', [playScript(ctx), 'publish'], { cwd: ctx.root }),
    OK,
  );
  if (res.code !== 0) {
    r.warn('G2', `Play did not take the release: ${lastLine(res)} — retry with: node scripts/play-release.ts publish`);
    return 'failed';
  }
  r.ok('G2', `${rel.version} (${rel.code}) is with Google for review, and on the internal track`);
  const testing = await irreversible(
    ctx,
    'build the release for the GitHub testing channel and publish it there',
    () => ctx.io.exec.run('node', [testingScript(ctx), String(rel.code)], { cwd: ctx.root }),
    OK,
  );
  if (testing.code === 0) r.ok('G4', `${rel.version}-${rel.code} is on the GitHub testing channel`);
  else r.warn('G4', `the GitHub testing channel does not have the release: ${lastLine(testing)} — retry with: node scripts/github-testing.ts ${rel.code}`);
  return 'published';
}

// ── G3 ────────────────────────────────────────────────────────────────
// The version's text can be written the moment the version exists; the
// submission needs the build, and the build is minutes to an hour behind
// the upload (Xcode Cloud has to build it first on that route). So: write,
// then ask each minute whether App Store Connect would take the
// submission, and submit when it would. A build that has not arrived when
// the wait runs out is not a failure of the release — it is a line saying
// what to run when it has.
const NOT_YET = /no build of|not VALID yet/;
const POLL_MS = 60_000;
/** Apple in a bad moment, as appstore-submit.py and xcode-cloud.py print it. */
const PASSING_FAILURE = /HTTP (429|50[0234])\b|URLError|timed out|Connection reset/;
/** What the script says of a version whose submission went through although its answer was lost. */
const SUBMITTED = /in state (WAITING_FOR_REVIEW|IN_REVIEW)\b/;
const SUBMIT_TRIES = 4;

async function appStore(ctx: Ctx, rel: Release, ios: IosState): Promise<AppStoreState> {
  const r = ctx.report;
  r.step('App Store — What’s New, and the submission');
  if (ios === 'skipped' || ios === 'none') {
    r.ok('G3', `skipped: ${ios === 'skipped' ? 'SKIP_APP_STORE=1' : 'no iOS build was sent'} — there is nothing to submit`);
    return 'skipped';
  }
  if (flag(ctx, 'NO_STORE_SUBMIT')) {
    r.ok('G3', 'skipped: NO_STORE_SUBMIT=1 — the build is not submitted for review');
    return 'skipped';
  }
  const minutes = Number(ctx.io.env.APP_STORE_WAIT_MIN ?? '') || 60;
  const retry = `node --experimental-strip-types --no-warnings scripts/release/main.ts appstore-metadata --create ${rel.version} && ./scripts/appstore-submit.py ${rel.version}`;

  // The last release still waiting for review takes no new version beside
  // it: it is replaced, once this build is VALID (replacePending.ts).
  // KEEP_PENDING=1 leaves it, and then there is no version to write to.
  if (!flag(ctx, 'KEEP_PENDING')) {
    const replaceCmd = `node --experimental-strip-types --no-warnings scripts/release/main.ts appstore-replace-pending ${rel.version}`;
    const [rc, ra] = tsTool(ctx, ['appstore-replace-pending', rel.version, '--wait-min', String(minutes)]);
    const replaced = await irreversible(
      ctx,
      `replace a version still waiting for App Review with ${rel.version}, once its build is VALID`,
      () => ctx.io.exec.run(rc, ra, { cwd: ctx.root }),
      OK,
    );
    for (const line of replaced.stdout.trim().split('\n').filter(Boolean)) r.say(`      ${line}`);
    if (replaced.code === NOT_VALID_YET) {
      r.warn('G3', `${lastLine(replaced)} — when it is: ${replaceCmd} && ${retry}`);
      return 'waiting';
    }
    if (replaced.code !== 0) {
      r.warn('G3', `the version in review was not replaced: ${lastLine(replaced)} — when that is cleared: ${replaceCmd} && ${retry}`);
      return 'failed';
    }
  }

  const [cmd, args] = tsTool(ctx, ['appstore-metadata', '--create', rel.version]);
  const meta = await irreversible(
    ctx,
    `write the App Store listing and What’s New for ${rel.version}`,
    () => ctx.io.exec.run(cmd, args, { cwd: ctx.root }),
    OK,
  );
  if (meta.code !== 0) {
    r.warn('G3', `the App Store listing was not written: ${lastLine(meta)} — when that is cleared: ${retry}`);
    return 'failed';
  }
  r.ok('G3', `listing and What’s New written for ${rel.version}`);

  const submit = `${ctx.root}/scripts/appstore-submit.py`;
  const deadline = ctx.io.clock.now() + minutes * 60_000;
  for (let asked = 0; !ctx.dryRun; asked++) {
    const ready = await ctx.io.exec.run(submit, [rel.version, '--dry-run'], { cwd: ctx.root });
    if (ready.code === 0) break;
    const why = lastLine(ready);
    if (!NOT_YET.test(why) && !PASSING_FAILURE.test(why)) {
      r.warn('G3', `App Store Connect would not take the submission: ${why} — when that is cleared: ./scripts/appstore-submit.py ${rel.version}`);
      return 'failed';
    }
    if (ctx.io.clock.now() >= deadline) {
      r.warn('G3', `after ${minutes} minutes: ${why}. Not submitted — when the build is there: ./scripts/appstore-submit.py ${rel.version}`);
      return 'waiting';
    }
    if (asked % 5 === 0) r.say(`      ⧗ ${why}; asking again each minute, for up to ${minutes} minutes`);
    await ctx.io.clock.sleep(POLL_MS);
  }
  const sent = await irreversible(
    ctx,
    `submit ${rel.version} to App Review`,
    // The script looks at what is there before each step (a build attached,
    // a submission open, the version in it), so running it again goes on
    // from where it was cut off.
    async () => {
      for (let i = 1; ; i++) {
        const res = await ctx.io.exec.run(submit, [rel.version], { cwd: ctx.root });
        if (res.code === 0 || (i > 1 && SUBMITTED.test(lastLine(res)))) return OK;
        if (i >= SUBMIT_TRIES || !PASSING_FAILURE.test(`${res.stderr}${res.stdout}`)) return res;
        r.say(`      ⧗ ${lastLine(res)}; submitting again in a minute`);
        await ctx.io.clock.sleep(POLL_MS);
      }
    },
    OK,
  );
  if (sent.code !== 0) {
    r.warn('G3', `the submission failed: ${lastLine(sent)} — retry with: ./scripts/appstore-submit.py ${rel.version}`);
    return 'failed';
  }
  r.ok('G3', `${rel.version} is submitted to App Review; it goes on sale when Apple approves it`);
  return 'submitted';
}

/** G2 and G3, in that order: Play answers in a minute, Apple may take the hour. */
export async function stores(ctx: Ctx, rel: Release, ios: IosState): Promise<Stores> {
  return { play: await play(ctx, rel), appStore: await appStore(ctx, rel, ios) };
}

/** Whether both stores ended where the run meant them to: sent, or skipped on purpose. */
export const storesDone = (s: Stores) => s.play !== 'failed' && s.appStore !== 'failed' && s.appStore !== 'waiting';

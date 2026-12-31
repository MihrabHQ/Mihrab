/**
 * The two stores the release submits to itself (scripts/release/stores.ts):
 * Play asked BEFORE anything is public whether it would take the bundle,
 * then sent it; the App Store's listing written, its build waited for, and
 * the version submitted. Held here: a refusal before the tag is a stop and
 * after it never is, the wait ends on the build and not on the clock alone,
 * and every switch that says "not this time" sends nothing.
 */
import { playValidates, stores, storesDone } from '../scripts/release/stores.ts';
import { ROOT, World, lines, stopOf } from './fixtures/releaseWorld';

const rel = { version: '2.28.0', tag: 'v2.28.0', oldVersion: '2.27.1', oldCode: 282, code: 283 };
const PLAY = `node ${ROOT}/scripts/play-release.ts publish`;
const TESTING = `node ${ROOT}/scripts/github-testing.ts 283`;
const SUBMIT = `${ROOT}/scripts/appstore-submit.py 2.28.0`;
const META = /main\.ts appstore-metadata --create 2\.28\.0$/;
const REPLACE = /main\.ts appstore-replace-pending 2\.28\.0 --wait-min \d+$/;

const world = () => new World().on(PLAY, {}).on(TESTING, {}).on(REPLACE, {}).on(META, {}).on(SUBMIT, {});

describe('G1 Play, before anything is public', () => {
  it('uploads, validates and deletes the edit — a dry run of the publish', async () => {
    const w = world();
    const ctx = w.ctx();
    await playValidates(ctx, rel);
    expect(w.calls.map(c => c.line)).toEqual([`${PLAY} --dry-run`]);
    expect(lines(ctx)).toEqual(['ok G1 Play takes 2.28.0 (283): uploaded, validated, and the edit deleted']);
  });

  it('a refusal is a stop, with Play\'s own reason', async () => {
    const w = world().on(`${PLAY} --dry-run`, { code: 1, stderr: 'Error: Play already holds versionCode 283\n' });
    const ctx = w.ctx();
    expect(await stopOf(() => playValidates(ctx, rel))).toContain('Play would not take 2.28.0 (283): Error: Play already holds versionCode 283');
  });

  it('SKIP_PLAY=1 asks nothing', async () => {
    const w = world();
    w.env.SKIP_PLAY = '1';
    await playValidates(w.ctx(), rel);
    expect(w.calls).toEqual([]);
  });
});

describe('G2 and G3, after the release is out', () => {
  it('sends the bundle to Play, writes the listing, and submits the build that is already there', async () => {
    const w = world();
    const ctx = w.ctx();
    expect(await stores(ctx, rel, 'local')).toEqual({ play: 'published', appStore: 'submitted' });
    expect(w.calls.map(c => c.line.replace(/^.*main\.ts /, 'main.ts '))).toEqual([
      PLAY,
      TESTING,
      'main.ts appstore-replace-pending 2.28.0 --wait-min 60',
      'main.ts appstore-metadata --create 2.28.0',
      `${SUBMIT} --dry-run`,
      SUBMIT,
    ]);
    expect(w.slept).toBe(0);
  });

  it('waits for the build, a minute at a time, and submits when Apple has processed it', async () => {
    let asked = 0;
    const w = world().on(`${SUBMIT} --dry-run`, () => {
      asked++;
      if (asked <= 3) return { code: 1, stderr: 'no build of 2.28.0 in App Store Connect yet\n' };
      if (asked <= 7) return { code: 1, stderr: 'build 512 (B): PROCESSING\nbuild not VALID yet — ask again when processing finishes\n' };
      return {};
    });
    const ctx = w.ctx();
    expect((await stores(ctx, rel, 'cloud')).appStore).toBe('submitted');
    expect(w.slept).toBe(7 * 60_000);
    expect(w.ran(SUBMIT).filter(c => !c.args.includes('--dry-run'))).toHaveLength(1);
  });

  it('a build that never arrives is "waiting", not a submission: the hour runs out and it says what to run', async () => {
    const w = world().on(`${SUBMIT} --dry-run`, { code: 1, stderr: 'no build of 2.28.0 in App Store Connect yet\n' });
    const ctx = w.ctx();
    const sold = await stores(ctx, rel, 'cloud');
    expect(sold).toEqual({ play: 'published', appStore: 'waiting' });
    expect(storesDone(sold)).toBe(false);
    expect(w.slept).toBe(60 * 60_000);
    expect(w.ran(SUBMIT).every(c => c.args.includes('--dry-run'))).toBe(true);
    expect(w.err.join('\n')).toContain('./scripts/appstore-submit.py 2.28.0');
  });

  it('APP_STORE_WAIT_MIN shortens the wait', async () => {
    const w = world().on(`${SUBMIT} --dry-run`, { code: 1, stderr: 'no build of 2.28.0 in App Store Connect yet\n' });
    w.env.APP_STORE_WAIT_MIN = '10';
    await stores(w.ctx(), rel, 'cloud');
    expect(w.slept).toBe(10 * 60_000);
  });

  it('any other refusal from App Store Connect ends the wait at once', async () => {
    const w = world().on(`${SUBMIT} --dry-run`, { code: 1, stderr: "What's New names 'android' — refusing\n" });
    const ctx = w.ctx();
    expect((await stores(ctx, rel, 'cloud')).appStore).toBe('failed');
    expect(w.slept).toBe(0);
    expect(w.ran(SUBMIT)).toHaveLength(1);
  });

  it('a listing that could not be written submits nothing', async () => {
    const w = world().on(META, { code: 1, stderr: 'HTTP 409: a version is already in review\n' });
    expect((await stores(w.ctx(), rel, 'cloud')).appStore).toBe('failed');
    expect(w.ran(SUBMIT)).toEqual([]);
  });

  it('Play refusing after the tag is a warning and a retry line, and the App Store still goes', async () => {
    const w = world().on(PLAY, { code: 1, stderr: 'Error: POST :commit -> 403\n' });
    const ctx = w.ctx();
    const sold = await stores(ctx, rel, 'local');
    expect(sold).toEqual({ play: 'failed', appStore: 'submitted' });
    expect(storesDone(sold)).toBe(false);
    expect(w.err.join('\n')).toContain('node scripts/play-release.ts publish');
  });

  it.each(['skipped', 'none'] as const)('with no iOS build (%s) there is nothing to submit, and nothing is asked of Apple', async ios => {
    const w = world();
    const sold = await stores(w.ctx(), rel, ios);
    expect(sold).toEqual({ play: 'published', appStore: 'skipped' });
    expect(storesDone(sold)).toBe(true);
    expect(w.calls.map(c => c.line)).toEqual([PLAY, TESTING]);
  });

  it('the GitHub testing channel gets the release after Play has it, and its refusal is a line and no more', async () => {
    const w = world().on(TESTING, { code: 1, stderr: 'Error: gh release: HTTP 502\n' });
    const sold = await stores(w.ctx(), rel, 'none');
    expect(storesDone(sold)).toBe(true);
    expect(w.err.join('\n')).toContain('node scripts/github-testing.ts 283');
    const refused = world().on(PLAY, { code: 1, stderr: 'no\n' });
    await stores(refused.ctx(), rel, 'none');
    expect(refused.ran(TESTING)).toEqual([]);
  });

  it('NO_STORE_SUBMIT=1 sends nothing to either store', async () => {
    const w = world();
    w.env.NO_STORE_SUBMIT = '1';
    expect(await stores(w.ctx(), rel, 'cloud')).toEqual({ play: 'skipped', appStore: 'skipped' });
    expect(w.calls).toEqual([]);
  });

  it('SKIP_PLAY=1 leaves Play alone and still submits to the App Store', async () => {
    const w = world();
    w.env.SKIP_PLAY = '1';
    expect(await stores(w.ctx(), rel, 'local')).toEqual({ play: 'skipped', appStore: 'submitted' });
    expect(w.ran(PLAY)).toEqual([]);
  });

  it('under a dry run it says what it would do and submits nothing', async () => {
    const w = world();
    const ctx = { ...w.ctx(), dryRun: true };
    await stores(ctx, rel, 'local');
    expect(w.calls).toEqual([]);
    expect(ctx.wouldDo).toEqual([
      'upload the bundle to Google Play and send it for review',
      'build the release for the GitHub testing channel and publish it there',
      'replace a version still waiting for App Review with 2.28.0, once its build is VALID',
      'write the App Store listing and What’s New for 2.28.0',
      'submit 2.28.0 to App Review',
    ]);
  });
});

describe('G3 when the last release is still waiting for App Review', () => {
  it('replaces it before writing What’s New, and says what it did', async () => {
    const w = world().on(REPLACE, { stdout: "cancelled 2.27.1's review submission\nrenamed 2.27.1 to 2.28.0\n" });
    const ctx = w.ctx();
    expect((await stores(ctx, rel, 'local')).appStore).toBe('submitted');
    const order = w.calls.map(c => c.line).filter(l => /replace-pending|appstore-metadata/.test(l));
    expect(order[0]).toMatch(REPLACE);
    expect(order[1]).toMatch(META);
    expect(w.out.join('\n')).toContain('renamed 2.27.1 to 2.28.0');
  });

  it('a build not VALID within the wait is "waiting": nothing written, nothing submitted, the old one still in the queue', async () => {
    const w = world().on(REPLACE, { code: 3, stderr: 'no build of 2.28.0 is VALID yet — 2.27.1 stays in review, untouched\n' });
    const ctx = w.ctx();
    expect((await stores(ctx, rel, 'cloud')).appStore).toBe('waiting');
    expect(w.ran(META)).toEqual([]);
    expect(w.ran(SUBMIT)).toEqual([]);
    expect(w.err.join('\n')).toContain('appstore-replace-pending 2.28.0');
  });

  it('a refusal (a version in review right now) is "failed", and says what to run once it is cleared', async () => {
    const w = world().on(REPLACE, { code: 1, stderr: '2.27.1 is in review right now — not pulled from under the reviewer.\n' });
    const ctx = w.ctx();
    expect((await stores(ctx, rel, 'local')).appStore).toBe('failed');
    expect(w.ran(META)).toEqual([]);
    expect(w.err.join('\n')).toContain('not pulled from under the reviewer');
  });

  it('KEEP_PENDING=1 does not ask', async () => {
    const w = world();
    w.env.KEEP_PENDING = '1';
    await stores(w.ctx(), rel, 'local');
    expect(w.ran(REPLACE)).toEqual([]);
  });
});

describe('G3 Apple in a bad moment', () => {
  it('keeps asking while App Store Connect answers 503', async () => {
    let asked = 0;
    const w = world().on(`${SUBMIT} --dry-run`, () => (asked++ < 2 ? { code: 1, stderr: 'HTTP 503: Service Unavailable\n' } : {}));
    expect((await stores(w.ctx(), rel, 'local')).appStore).toBe('submitted');
    expect(w.slept).toBe(120_000);
  });

  it('submits again after a 500, and takes a version already in review as the answer it lost', async () => {
    let sent = 0;
    const w = world().on(new RegExp(`${SUBMIT.replace(/[.]/g, '\\.')}$`), () =>
      sent++
        ? { code: 1, stderr: 'not editable/submittable in state WAITING_FOR_REVIEW\n' }
        : { code: 1, stderr: 'PATCH /v1/reviewSubmissions/s -> HTTP 500: oops\n' },
    );
    expect((await stores(w.ctx(), rel, 'local')).appStore).toBe('submitted');
    expect(sent).toBe(2);
  });

  it('does not submit twice what Apple refused', async () => {
    let sent = 0;
    const w = world().on(new RegExp(`${SUBMIT.replace(/[.]/g, '\\.')}$`), () => {
      sent++;
      return { code: 1, stderr: 'POST /v1/reviewSubmissionItems -> HTTP 409: not ready\n' };
    });
    expect((await stores(w.ctx(), rel, 'local')).appStore).toBe('failed');
    expect(sent).toBe(1);
  });
});

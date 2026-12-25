/**
 * The step that improves the cycle rather than the release.
 *
 * Every other check in release.sh stops a bad release. This one stops a
 * bad *cycle*: the same mistake being paid for twice because nobody wrote
 * down what the first one cost.
 *
 * A release that changed the cycle, or that had to be aborted and
 * restarted, leaves `**Lesson:** _(unfilled)_` in docs/release-log.md, and
 * the next release refuses to start until it says something. A clean run
 * that touched none of the machinery writes "none needed" by itself.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { CYCLE_PATHS as paths } from '../scripts/release/preflight.ts';

const ROOT = path.join(__dirname, '..');
const journal = readFileSync(path.join(ROOT, 'docs', 'release-log.md'), 'utf8');
const ignore = readFileSync(path.join(ROOT, '.gitignore'), 'utf8');

describe('the lesson gate', () => {

  it('leaves an unfilled lesson only on the newest entry', () => {
    // THIS USED TO ASSERT THERE WERE NONE AT ALL, and that made every
    // release that touched the cycle fail CI — by construction, not by
    // accident. `release.sh` WRITES `_(unfilled)_` into the release commit
    // and the human fills it in the commit after; CI runs on the release
    // commit, in the window where the marker is supposed to exist. Four red
    // builds on main before anyone connected them: 2.13.1, 2.13.2, 2.13.4
    // and 2.13.5 all failed here, and 2.13.3 passed only because it was a
    // clean run that wrote "none needed" instead.
    //
    // Two individually sensible rules — "the release records what it cost"
    // and "the journal is always ready for the next release" — that cannot
    // both hold at the same commit. The real invariant is the one the gate
    // in a release actually enforces: a lesson may be owed, but only for
    // the release that just went out. An unfilled marker anywhere ELSE is a
    // lesson that was skipped and forgotten, which is the thing worth
    // failing over.
    const lines = journal.split('\n');
    const unfilled = lines
      .map((l, i) => (l === '**Lesson:** _(unfilled)_' ? i : -1))
      .filter(i => i >= 0);
    expect(unfilled.length).toBeLessThanOrEqual(1);
    if (unfilled.length === 1) {
      const newestEntry = lines.reduce(
        (found, l, i) => (/^## /.test(l) ? i : found),
        -1,
      );
      // Below the last `## ` heading, so it belongs to the release that has
      // only just been cut and not to some entry further up the file.
      expect(unfilled[0]).toBeGreaterThan(newestEntry);
    }
  });

  it('every entry carries a Lesson line', () => {
    const entries = journal.split('\n').filter(l => /^## /.test(l)).length;
    const lessons = journal.split('\n').filter(l => /^\*\*Lesson:\*\*/.test(l)).length;
    expect(entries).toBeGreaterThan(0);
    expect(lessons).toBe(entries);
  });
});

describe('what counts as changing the cycle', () => {
  it.each([
    'scripts/release.sh',
    'scripts/verify-release.sh',
    'scripts/build-catalyst.sh',
    'scripts/sync-version.js',
    'scripts/xcode-cloud.py',
    '.github/workflows',
    'docs/DISTRIBUTION.md',
  ])('%s is machinery', p => {
    expect(paths).toContain(p);
  });

  it('release notes are not machinery', () => {
    // They change every single release by definition. Flagging them would
    // mark every release as cycle-changing, and a signal that is always
    // on is not a signal.
    expect(paths).not.toContain('fastlane');
  });
});

describe('the aborts are evidence', () => {
  it('kept outside the repo', () => {
    expect(ignore).toContain('.release-attempts.log');
  });
});

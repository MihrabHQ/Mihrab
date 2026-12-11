/**
 * The whole cut (scripts/release/release.ts): the order of the phases, the
 * exit status, and the attempts log — with each phase replaced by a stub,
 * since every phase has its own suite. What is held here is what only the
 * cut decides: a dry run stops before publishing and undoes its stamps, a
 * stop AND a crash are both written down, a failed verification lets the
 * published release finish and exits 1, and a release whose own commit
 * fails CI exits 1.
 */
import type { Ctx } from '../scripts/release/common.ts';
import { release } from '../scripts/release/release.ts';
import { preflight } from '../scripts/release/preflight.ts';
import { build } from '../scripts/release/build.ts';
import { ciOnRelease, cleanup, installAsUser, publish } from '../scripts/release/publish.ts';
import { verify } from '../scripts/release/verify.ts';
import { playValidates, stores } from '../scripts/release/stores.ts';
import { GRADLE, HOME, ROOT, World } from './fixtures/releaseWorld';

jest.mock('../scripts/release/preflight.ts', () => ({
  ...jest.requireActual('../scripts/release/preflight.ts'),
  preflight: jest.fn(),
}));
jest.mock('../scripts/release/build.ts', () => ({
  ...jest.requireActual('../scripts/release/build.ts'),
  build: jest.fn(),
}));
jest.mock('../scripts/release/publish.ts', () => ({
  ...jest.requireActual('../scripts/release/publish.ts'),
  publish: jest.fn(),
  installAsUser: jest.fn(),
  ciOnRelease: jest.fn(),
  cleanup: jest.fn(),
}));
jest.mock('../scripts/release/stores.ts', () => ({
  ...jest.requireActual('../scripts/release/stores.ts'),
  playValidates: jest.fn(),
  stores: jest.fn(),
}));
jest.mock('../scripts/release/verify.ts', () => ({
  ...jest.requireActual('../scripts/release/verify.ts'),
  verify: jest.fn(),
}));

const mocked = <T extends (...a: never[]) => unknown>(f: T) => f as unknown as jest.Mock;
const ATTEMPTS = `${ROOT}/.release-attempts.log`;
const BUILT = { apk: '/b/app.apk', aab: '/b/app.aab', zip: '/b/Mihrab-macOS-2.28.0.zip' };

beforeEach(() => {
  jest.clearAllMocks();
  mocked(preflight).mockResolvedValue('');
  mocked(build).mockResolvedValue(BUILT);
  mocked(publish).mockResolvedValue({ releaseSha: 'feedbeef00', ios: 'cloud' });
  mocked(verify).mockResolvedValue(0);
  mocked(installAsUser).mockResolvedValue(undefined);
  mocked(ciOnRelease).mockResolvedValue({ state: 'green', url: 'https://ci/1' });
  mocked(cleanup).mockResolvedValue(undefined);
  mocked(playValidates).mockResolvedValue(undefined);
  mocked(stores).mockResolvedValue({ play: 'published', appStore: 'submitted' });
});

const world = () => new World().file(`${ROOT}/android/app/build.gradle`, GRADLE);

describe('the cut', () => {
  it('a whole release that goes green exits 0, having run every phase in order', async () => {
    const w = world();
    expect(await release(w.io(), ROOT, HOME, ['2.28.0'])).toBe(0);
    const order = [preflight, build, playValidates, publish, verify, installAsUser, ciOnRelease, stores, cleanup].map(
      f => mocked(f).mock.invocationCallOrder[0],
    );
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(w.out.join('\n')).toContain('2.28.0 (283) is live on GitHub, Homebrew and the F-Droid recipe.');
    expect(w.files.has(ATTEMPTS)).toBe(false);
  });

  it('a dry run builds, cleans up, and publishes nothing', async () => {
    const w = world().on('git checkout --', {});
    expect(await release(w.io(), ROOT, HOME, ['2.28.0', '--dry-run'])).toBe(0);
    expect(build).toHaveBeenCalledTimes(1);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(publish).not.toHaveBeenCalled();
    expect(verify).not.toHaveBeenCalled();
    // Play is asked whether it would take the bundle even so: that is what a dry run is for.
    expect(playValidates).toHaveBeenCalledTimes(1);
    expect(stores).not.toHaveBeenCalled();
    const out = w.out.join('\n');
    expect(out).toContain('Dry run. Everything that can fail has passed.');
    expect(out).toContain('/b/Mihrab-macOS-2.28.0.zip');
    // It puts its own version bump back: left behind, it stopped the next
    // real run as a "tracked change" (2.28.1).
    const undo = w.ran('git checkout --')[0].args;
    expect(undo).toEqual(expect.arrayContaining(['android/app/build.gradle', 'desktop/package.json', 'docs']));
    expect(out).toContain('The version bump has been undone');
    // The context the phases were handed is not a dry run: the shell's dry
    // run stops before publishing rather than pretending through it.
    expect((mocked(build).mock.calls[0][0] as Ctx).dryRun).toBe(false);
  });

  it('a stop is written to the attempts log and exits 1', async () => {
    mocked(preflight).mockImplementation(async (ctx: Ctx) => ctx.report.stop('P3', 'not on main'));
    const w = world();
    expect(await release(w.io(), ROOT, HOME, ['2.28.0'])).toBe(1);
    expect(w.files.get(ATTEMPTS)).toBe('2026-09-29T12:00:00Z\t2.28.0\tnot on main\n');
    expect(build).not.toHaveBeenCalled();
  });

  it('a crash is an abort too: logged, its stack printed, exit 1', async () => {
    mocked(build).mockRejectedValue(new TypeError("Cannot read properties of undefined (reading 'zip')\nsecond line"));
    const w = world();
    expect(await release(w.io(), ROOT, HOME, ['2.28.0'])).toBe(1);
    expect(w.files.get(ATTEMPTS)).toBe(
      "2026-09-29T12:00:00Z\t2.28.0\tthe release tool crashed: Cannot read properties of undefined (reading 'zip')\n",
    );
    expect(w.err.join('\n')).toMatch(/TypeError: Cannot read properties[\s\S]*at /);
    expect(publish).not.toHaveBeenCalled();
  });

  it('a failed verification does not cut the published release short: the rest runs, the summary prints, exit 1', async () => {
    mocked(verify).mockResolvedValue(1);
    const w = world();
    expect(await release(w.io(), ROOT, HOME, ['2.28.0'])).toBe(1);
    expect(installAsUser).toHaveBeenCalledTimes(1);
    expect(ciOnRelease).toHaveBeenCalledTimes(1);
    expect(w.out.join('\n')).toContain('Still yours to do');
    expect(w.err.join('\n')).toContain('v2.28.0 is published, and its verification failed');
    // Not an aborted attempt: nothing was stopped.
    expect(w.files.has(ATTEMPTS)).toBe(false);
  });

  it('every problem preflight found is its own line in the attempts log', async () => {
    const { PrepStop } = jest.requireActual('../scripts/release/preflight.ts');
    mocked(preflight).mockRejectedValue(new PrepStop(['not on main', 'missing in-app release notes: release-notes/en/283.txt']));
    const w = world();
    expect(await release(w.io(), ROOT, HOME, ['2.28.0'])).toBe(1);
    expect(w.files.get(ATTEMPTS)).toBe(
      '2026-09-29T12:00:00Z\t2.28.0\tnot on main\n2026-09-29T12:00:00Z\t2.28.0\tmissing in-app release notes: release-notes/en/283.txt\n',
    );
  });

  it('a release whose own commit fails CI exits 1 — after the summary, and without a stop', async () => {
    mocked(ciOnRelease).mockResolvedValue({ state: 'red', url: 'https://ci/9' });
    const w = world();
    expect(await release(w.io(), ROOT, HOME, ['2.28.0'])).toBe(1);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(w.out.join('\n')).toContain('is live — and its own commit fails CI');
    expect(w.files.has(ATTEMPTS)).toBe(false);
  });

  it('both stores sent: the summary leaves one thing for a person, the Microsoft Store', async () => {
    const w = world();
    expect(await release(w.io(), ROOT, HOME, ['2.28.0'])).toBe(0);
    const out = w.out.join('\n');
    expect(out).toContain('Still yours to do — one needs a human at a console');
    expect(out).toContain('SENT: with Google for review');
    expect(out).toContain('SUBMITTED to App Review');
    expect(out).not.toContain('upload /b/app.aab');
  });

  it('Play refusing the bundle stops the cut before anything is published', async () => {
    mocked(playValidates).mockImplementation(async (ctx: Ctx) => ctx.report.stop('G1', 'Play would not take 2.28.0 (283)'));
    const w = world();
    expect(await release(w.io(), ROOT, HOME, ['2.28.0'])).toBe(1);
    expect(publish).not.toHaveBeenCalled();
    expect(w.files.get(ATTEMPTS)).toContain('Play would not take 2.28.0 (283)');
  });

  it.each([
    [{ play: 'failed', appStore: 'submitted' }, 1],
    [{ play: 'published', appStore: 'waiting' }, 1],
    [{ play: 'published', appStore: 'failed' }, 1],
    [{ play: 'skipped', appStore: 'skipped' }, 0],
  ])('a store left without its release is exit 1, one skipped on purpose is not: %j', async (sold, status) => {
    mocked(stores).mockResolvedValue(sold);
    const w = world();
    expect(await release(w.io(), ROOT, HOME, ['2.28.0'])).toBe(status);
    // Not a stop: the release is public, and the summary says what is left.
    expect(w.files.has(ATTEMPTS)).toBe(false);
    expect(w.out.join('\n')).toContain('Still yours to do');
  });

  it('no version, or not X.Y.Z, is a stop logged against "?" or the bad version', async () => {
    const w = world();
    expect(await release(w.io(), ROOT, HOME, [])).toBe(1);
    expect(await release(w.io(), ROOT, HOME, ['2.28'])).toBe(1);
    expect(w.files.get(ATTEMPTS)).toBe(
      '2026-09-29T12:00:00Z\t?\tusage: release.sh X.Y.Z [--dry-run] | release.sh --unreleased\n' +
        "2026-09-29T12:00:00Z\t2.28\tversion must be X.Y.Z, got '2.28'\n",
    );
    expect(preflight).not.toHaveBeenCalled();
  });
});

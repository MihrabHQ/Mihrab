/**
 * I — installing the published cask the way a user does, and asking
 * whether the widget extension is still registered once the install has
 * settled.
 *
 * Replacing the app makes macOS drop the extension's record a few seconds
 * after the postflight registered it (measured 2026-12-15: five seconds
 * gone, then back). The 2.45.1 release asked once, the instant brew
 * returned, and stopped on a gap the cask itself was about to close. So it
 * asks twice, fifteen seconds apart, and only the second answer is about
 * what a user's Mac is left with.
 */
import { installAsUser } from '../scripts/release/publish.ts';
import { World, lines, stopOf } from './fixtures/releaseWorld';

const rel = { version: '2.28.0', tag: 'v2.28.0', oldVersion: '2.27.1', oldCode: 282, code: 283 };
const REGISTERED = { stdout: '+ maccatalyst.com.hassan.prayerapp.PrayerWidgetExtension(2.28.0)\n' };

/** A machine where brew installs 2.28.0, notarized; `pluginkit -m` answers in turn. */
function machine(...pluginkit: boolean[]) {
  let asked = 0;
  return new World()
    .on('/bin/sh -c command -v brew', {})
    .on('brew', {})
    .on('/usr/libexec/PlistBuddy', { stdout: '2.28.0\n' })
    .on('xcrun stapler validate', {})
    .on('pluginkit -m', () => (pluginkit[Math.min(asked++, pluginkit.length - 1)] ? REGISTERED : {}));
}

describe('I the widget extension after a real install', () => {
  it('passes only when it is registered when brew returns AND fifteen seconds later', async () => {
    const w = machine(true, true);
    const ctx = w.ctx();
    await installAsUser(ctx, rel);
    expect(w.ran('pluginkit -m')).toHaveLength(2);
    expect(w.slept).toBe(15_000);
    expect(lines(ctx)).toContain('ok I widget extension registered by the cask, with no launch, and still there 15 s on');
  });

  it('stops when the record is dropped after brew returns — the late delete the postflight lost to', async () => {
    const w = machine(true, false);
    expect(await stopOf(() => installAsUser(w.ctx(), rel))).toMatch(
      /registered when brew returned and is GONE 15 s later — .*every Mac upgrading to 2\.28\.0 loses its widgets/,
    );
  });

  it('stops at once, without waiting, when nothing registered it at all', async () => {
    const w = machine(false);
    expect(await stopOf(() => installAsUser(w.ctx(), rel))).toMatch(/NOT registered after a real install/);
    expect(w.ran('pluginkit -m')).toHaveLength(1);
    expect(w.slept).toBe(0);
  });
});

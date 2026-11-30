/**
 * A header item that still has a parent does not take the app down.
 *
 * Found 2026-11-30 by the app's own crash note (src/crash), the first
 * morning it existed: `IllegalStateException: The specified child already
 * has a parent`, out of `ScreenStackHeaderConfig.onUpdate` in
 * react-native-screens, on a cold start by a link. Reproduced on an API 37
 * emulator: one cold start in twelve by `mihrab://read/36`, the way a
 * widget or a notification opens the app — the navigation state is reset
 * while the first screens are still mounting, and a header item is handed
 * to a toolbar while it is still a child of something.
 *
 * The cure is in the library's patch, Kotlin a Jest run cannot execute.
 * What is held here is that the patch still carries it.
 */
import { readFileSync } from 'fs';
import path from 'path';

const patch = readFileSync(path.join(__dirname, '..', 'patches', 'react-native-screens+4.28.0.patch'), 'utf8');
const added = patch
  .split('\n')
  .filter(l => l.startsWith('+') && !l.startsWith('+++'))
  .map(l => l.slice(1))
  .join('\n');

describe('a header item handed to the toolbar while it still has a parent', () => {
  it('is taken out of that parent first — also one Android is still animating out', () => {
    expect(added).toMatch(
      /\(view\.parent as\? android\.view\.ViewGroup\)\?\.let \{ stale ->[\s\S]*?stale\.endViewTransition\(view\)\s*stale\.removeView\(view\)\s*\}/,
    );
  });

  it('is added only once it is free, and left for the next update otherwise', () => {
    expect(added).toMatch(/if \(view\.parent == null\) \{\s*toolbar\.addView\(view\)\s*\}/);
    // The bare call the library shipped is what the patch removes.
    expect(patch).toMatch(/^-\s+toolbar\.addView\(view\)$/m);
  });

  it('says so in the log, so the next report shows which parent it was', () => {
    expect(added).toMatch(/android\.util\.Log\.w\(\s*"RNScreens",/);
  });

  it('holds only source files: no build output slipped into the patch', () => {
    const files = patch.split('\n').filter(l => l.startsWith('diff --git'));
    expect(files).toHaveLength(5);
    expect(files.join('\n')).not.toMatch(/android\/build\/|\.cxx\//);
  });
});

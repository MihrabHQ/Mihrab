/**
 * Under System the app learns of light and dark from its own window's
 * traits. A window pinned to a theme (`Appearance.setColorScheme`) has no
 * change to tell, so under System it must never be pinned, on any device:
 * the Mac once was, to the theme it had opened in, and stayed there.
 */
import fs from 'fs';
import path from 'path';

const root = fs.readFileSync(path.join(__dirname, '..', 'src', 'AppNavigationRoot.tsx'), 'utf8');

it('under System the window is released before anything can pin it, with no exception', () => {
  const at = root.indexOf("if (settings.appearance === 'system') {\n      Appearance.setColorScheme('unspecified');\n      return;\n    }");
  expect(at).toBeGreaterThan(-1);
  const calls = [...root.matchAll(/Appearance\.setColorScheme\(/g)].map(m => m.index ?? 0);
  expect(calls).toHaveLength(2);
  // The other call, the one that pins, is after the return.
  expect(Math.max(...calls)).toBeGreaterThan(at + 100);
  expect(root.slice(Math.max(...calls), Math.max(...calls) + 200)).not.toContain("'system'");
});

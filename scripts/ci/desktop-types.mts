/**
 * The desktop's and the browser's own code (desktop/web, desktop/electron),
 * read by TypeScript: `npm run preflight` and the Desktop workflow run it.
 *
 * It is JavaScript but for the native modules, whose stand-ins are held to the
 * phones' definitions (desktop/web/native/standsFor.ts), and is read less
 * strictly than `src/`. `src/` comes along because the page is made of it;
 * what it says of that is left out here, since `src/` is held to more by the
 * app's own check.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..', '..');
// Electron's and react-native-web's types come with the desktop's own packages.
if (!existsSync(path.join(ROOT, 'desktop/node_modules/electron'))) {
  console.log('desktop-types: desktop/node_modules is not installed — skipped (the Desktop workflow runs it)');
  process.exit(0);
}
const r = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/typescript7/bin/tsc'), '--pretty', 'false', '-p', 'desktop'], {
  cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28,
});
// A complaint is a line that begins with its file, and indented lines of detail.
const ours: string[] = [];
let keep = false;
for (const line of (r.stdout + r.stderr).split('\n')) {
  if (/^\S/.test(line)) keep = /^(desktop\/|error )/.test(line);
  if (keep && line) ours.push(line);
}
if (ours.length || r.status == null) {
  console.error(ours.join('\n') || String(r.error));
  process.exit(1);
}

#!/usr/bin/env node
/**
 * Turn a crash report's stack back into files and lines.
 *
 *   node scripts/symbolicate-crash.ts report.txt
 *   pbpaste | node scripts/symbolicate-crash.ts -          # the email, copied
 *   node scripts/symbolicate-crash.ts report.txt --maps release-maps/2.41.0-304 --flavor play
 *
 * The report (src/crash/crashReport.ts) says which build crashed —
 * "App: 2.41.0 (304) play" — and the maps of that build were kept by
 * scripts/keep-release-maps.sh when it was released. The JavaScript stack
 * goes through metro-symbolicate with the bundle's map; a native trace
 * goes through R8's `retrace` with the mapping, where the Android SDK's
 * command-line tools are installed (our own package is not renamed, so a
 * trace is usually readable without it).
 *
 * Android only: an iOS build's bundle is made by Xcode Cloud and its map is
 * not kept here. An iOS report still names the functions.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { spawnSync } from 'child_process';

const ROOT = path.join(import.meta.dirname, '..');
const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const mapsArg = flag('--maps');
const flavorArg = flag('--flavor');
const file = args[0];
if (!file) {
  console.error('Usage: symbolicate-crash.ts <report.txt | -> [--maps <dir>] [--flavor play|github|fdroid]');
  process.exit(1);
}
const report = fs.readFileSync(file === '-' ? 0 : file, 'utf8');

const app = /^App: (\S+) \((\d+)\)(?: (play|github|fdroid))?/m.exec(report);
const dir = mapsArg ? path.resolve(mapsArg) : app ? path.join(ROOT, 'release-maps', `${app[1]}-${app[2]}`) : null;
if (!dir || !fs.existsSync(dir)) {
  console.error(
    dir
      ? `No maps at ${path.relative(ROOT, dir)}. They are kept at release (scripts/keep-release-maps.sh); pass --maps <dir> to name another place.`
      : 'The report has no "App: <version> (<build>)" line; pass --maps <dir>.',
  );
  process.exit(1);
}
const have = (suffix: any) => fs.readdirSync(dir).filter(f => f.endsWith(suffix)).map(f => f.slice(0, -suffix.length));
const pick = (suffix: string) => {
  const flavors = have(suffix);
  const flavor = [flavorArg, app && app[3], 'play', 'github', 'fdroid'].find(f => f && flavors.includes(f));
  return flavor ? path.join(dir, `${flavor}${suffix}`) : null;
};
const unpack: any = (gz: any) => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mihrab-maps-')), path.basename(gz, '.gz'));
  fs.writeFileSync(out, zlib.gunzipSync(fs.readFileSync(gz)));
  return out;
};

console.log(report.split('\n').filter(l => /^(App|System|Language|When|Run|Screen|Error|Cause): /.test(l)).join('\n'));

const bundleMap = pick('.bundle.map.gz');
if (/index\.android\.bundle:\d+:\d+/.test(report)) {
  if (!bundleMap) {
    console.error('\nNo bundle map kept for this build.');
  } else {
    const stack = report.split('\n').filter(l => /index\.android\.bundle:\d+:\d+/.test(l)).join('\n');
    const bin = path.join(ROOT, 'node_modules', '.bin', 'metro-symbolicate');
    const run = spawnSync(bin, [unpack(bundleMap)], { input: stack, encoding: 'utf8', maxBuffer: 64 << 20 });
    console.log(`\nJavaScript stack (${path.basename(bundleMap)}):`);
    console.log(run.status === 0 ? run.stdout.trimEnd() : `metro-symbolicate failed: ${run.stderr}`);
  }
}

// The lines after "Native crash at …:", up to the next blank one.
const reportLines = report.split('\n');
const nativeAt = reportLines.findIndex(l => l.startsWith('Native crash at '));
const nativeEnd = nativeAt < 0 ? -1 : reportLines.findIndex((l, i) => i > nativeAt && l.trim() === '');
const native: [null, string] | null = nativeAt < 0 ? null : [null, reportLines.slice(nativeAt + 1, nativeEnd < 0 ? undefined : nativeEnd).join('\n')];
if (native) {
  const mapping = pick('.mapping.txt.gz');
  const retrace: any = [process.env.ANDROID_HOME, path.join(os.homedir(), 'Library/Android/sdk')]
    .filter(Boolean)
    .map((sdk: any) => path.join(sdk, 'cmdline-tools/latest/bin/retrace'))
    .find((p) => fs.existsSync(p));
  console.log('\nNative trace:');
  if (mapping && retrace) {
    const run: any = spawnSync(retrace, [unpack(mapping)], { input: native[1], encoding: 'utf8', maxBuffer: 64 << 20 });
    console.log(run.status === 0 ? run.stdout.trimEnd() : native[1]);
  } else {
    console.log(native[1]);
    if (!retrace) console.error('(retrace not found: Android SDK command-line tools; shown as reported)');
  }
}

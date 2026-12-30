#!/usr/bin/env node
/**
 * F-Droid's recipe, held to what the app is now.
 *
 *   node scripts/ci/fdroid-recipe.ts              our copy (contrib/fdroid/com.prayer_times.yml)
 *   node scripts/ci/fdroid-recipe.ts --upstream   the one F-Droid builds from, read from fdroiddata
 *
 * F-Droid's bot writes each new version's entry by copying the one before it.
 * So a recipe that names a library the app has dropped, or an NDK it no
 * longer uses, fails every version from then on, and nobody here is told:
 * 3.0.0 took react-native-track-player out and moved to NDK 28, and F-Droid
 * stayed on 2.47.0 (fdroiddata !64577: "Non-exist scanignore path").
 *
 * Upstream is asked before a release and said, not held: the way to mend it
 * is a merge request with the new version in it, which needs the tag first
 * (docs/DISTRIBUTION.md §2, "When the recipe has to change").
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..', '..');
const OURS = 'contrib/fdroid/com.prayer_times.yml';
const UPSTREAM = 'https://gitlab.com/fdroid/fdroiddata/-/raw/master/metadata/com.prayer_times.yml';

/** The last version's entry: the one the bot copies. */
function lastBuild(recipe: string): string {
  const at = recipe.lastIndexOf('\n  - versionName:');
  if (at < 0) throw new Error('no build in the recipe');
  return recipe.slice(at + 1).split(/\n(?=\S)/)[0] ?? '';
}

/** The entries of one of its lists (`scanignore`, `scandelete`). */
function listOf(build: string, key: string): string[] {
  const block = new RegExp(`^    ${key}:\\n((?:      .*\\n?)+)`, 'm').exec(build)?.[1] ?? '';
  return [...block.matchAll(/^      - (.+)$/gm)].map(m => (m[1] ?? '').trim());
}

export type Tree = { exists: (file: string) => boolean; gradle: string };

/** What of a recipe no longer fits the app, in words; empty where it does. */
export function misfits(recipe: string, tree: Tree): string[] {
  const build = lastBuild(recipe);
  const out: string[] = [];
  for (const key of ['scanignore', 'scandelete']) {
    for (const file of listOf(build, key)) if (!tree.exists(file)) out.push(`${key} names ${file}, which the app no longer has`);
  }
  const ndk = /^    ndk: (\S+)$/m.exec(build)?.[1];
  const wants = /ndkVersion = "([^"]+)"/.exec(tree.gradle)?.[1];
  if (ndk !== wants) out.push(`it installs NDK ${ndk ?? 'none'}, and the app is built with ${wants ?? 'none'}`);
  return out;
}

export const appTree = (root: string): Tree => ({
  exists: file => fs.existsSync(path.join(root, file)),
  gradle: fs.readFileSync(path.join(root, 'android/build.gradle'), 'utf8'),
});

async function main(): Promise<void> {
  const upstream = process.argv.includes('--upstream');
  let recipe: string;
  if (upstream) {
    const answer = await fetch(UPSTREAM, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
    if (!answer?.ok) {
      console.log("F-Droid's recipe could not be read: not checked");
      return;
    }
    recipe = await answer.text();
  } else {
    recipe = fs.readFileSync(path.join(ROOT, OURS), 'utf8');
  }
  const wrong = misfits(recipe, appTree(ROOT));
  for (const w of wrong) console.log(`✗ ${w}`);
  if (wrong.length > 0) {
    process.exitCode = 1;
    return;
  }
  console.log(`✓ ${upstream ? "F-Droid's recipe" : 'our copy of the recipe'} fits the app`);
}

if (process.argv[1] === import.meta.filename) void main();

/**
 * Where the desktop app keeps its files, and the one rule every file IPC
 * obeys: a path the renderer names must resolve inside the app's own data
 * folder. The renderer is our code, but it also renders text from the
 * network (translations, sync envelopes), and a path check is cheap.
 */
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

/**
 * The read-only files shipped with the app — the Qur'an text and
 * translations and the adhan recordings. Packaged, they sit in
 * resources/bundle; from a checkout, in build/bundle (scripts/bundle-assets.ts).
 */
function bundleDir() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'bundle')
    : path.resolve(__dirname, '..', 'build', 'bundle');
}

function roots() {
  const data = app.getPath('userData');
  return {
    data,
    documents: path.join(data, 'Documents'),
    cache: path.join(data, 'Caches'),
    bundle: bundleDir(),
  };
}

function within(base, resolved) {
  const rel = path.relative(base, resolved);
  return !(rel.startsWith('..') || path.isAbsolute(rel));
}

/**
 * Where a path really is: links followed for as much of it as exists, and
 * the part that does not exist yet (a file about to be written) put back
 * on the end.
 *
 * `path.resolve` only reads the spelling. A link inside the data folder
 * that points out of it passed the check on its spelling while the file it
 * named was somewhere else entirely (security review, December 2026).
 */
function real(p) {
  const tail = [];
  let at = p;
  for (;;) {
    try {
      return path.join(fs.realpathSync.native(at), ...tail.reverse());
    } catch (e) {
      if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
      const up = path.dirname(at);
      if (up === at) return p;
      tail.push(path.basename(at));
      at = up;
    }
  }
}

/** Inside `base`, by spelling AND by where the links lead. */
function contained(base, resolved) {
  return within(base, resolved) && within(real(base), real(resolved));
}

/**
 * The main process's own files in the data folder: the secure store, the
 * list of folders the user granted, the window's state, the scheduled
 * notifications. The renderer reaches them only through their own IPC —
 * never as files, or the path check would hand it the store it is there
 * to stand in front of, and let it grant itself a folder.
 */
const MAIN_ONLY = ['secure-store.json', 'sync-folders.json', 'desktop-state.json', 'notifications.json'];
function mainOnly(resolved) {
  const data = roots().data;
  const rel = path.relative(real(data), real(resolved));
  const relSpelt = path.relative(data, resolved);
  // Without regard to case: Windows opens `Secure-Store.json` as the same
  // file, and a name that only differs so is nobody's file to keep.
  return [rel, relSpelt]
    .map(r => r.toLowerCase())
    .some(r => MAIN_ONLY.some(name => r === name || r === `${name}.tmp`));
}

/** A path the renderer may write: inside the app's data folder only. */
function inside(p) {
  if (typeof p !== 'string' || p.length === 0) throw new Error('path required');
  const resolved = path.resolve(p);
  if (!contained(roots().data, resolved) || mainOnly(resolved)) {
    throw new Error(`path outside the app's data folder: ${p}`);
  }
  return resolved;
}

/**
 * A path the renderer may write a whole tree to, move, or remove: inside
 * the data folder and BELOW it, never the folder itself.
 *
 * `inside` looks at one path. A recursive copy lands every file of its
 * source under the destination, so a folder holding a `sync-folders.json`,
 * copied onto the data folder, replaced the list of folders the user
 * granted — and the sync calls then read, wrote and removed files wherever
 * the page said (security review, Dec 2026). The main process's files are
 * all directly in the data folder, so a tree that cannot land on it cannot
 * land on them; removing the folder itself would take them too.
 */
function below(p) {
  const resolved = inside(p);
  const data = roots().data;
  if (resolved === path.resolve(data) || real(resolved) === real(data)) {
    throw new Error(`not the app's data folder itself: ${p}`);
  }
  return resolved;
}

/** A path the renderer may read: its data folder, or the app's own bundle. */
function readable(p) {
  if (typeof p !== 'string' || p.length === 0) throw new Error('path required');
  const resolved = path.resolve(p);
  const r = roots();
  if ((!contained(r.data, resolved) && !contained(r.bundle, resolved)) || mainOnly(resolved)) {
    throw new Error(`path outside the app's folders: ${p}`);
  }
  return resolved;
}

module.exports = { roots, inside, below, readable, contained, mainOnly, MAIN_ONLY };

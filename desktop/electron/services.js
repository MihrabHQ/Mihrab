/**
 * The rest of what the phones do natively: encrypted storage, "share" as
 * save-to-disk, capturing a view as an image, keeping the screen awake, and
 * the user's sync folder.
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { app, dialog, ipcMain, powerSaveBlocker, safeStorage } = require('electron');
const crypto = require('crypto');
const { contained, inside, mainOnly, readable, roots } = require('./paths');
const { drawMarkup } = require('./drawMarkup');

function jsonFile(name) {
  const file = () => path.join(app.getPath('userData'), name);
  return {
    read() {
      try {
        return JSON.parse(fs.readFileSync(file(), 'utf8'));
      } catch {
        return {};
      }
    },
    write(obj) {
      const f = file();
      fs.writeFileSync(`${f}.tmp`, JSON.stringify(obj));
      fs.renameSync(`${f}.tmp`, f);
    },
  };
}

// ── Encrypted storage ───────────────────────────────────────────────────
const secrets = jsonFile('secure-store.json');

/**
 * The keys that are never stored without real encryption: this device's
 * sync identity and who it trusts. The same three as
 * src/storage/sensitiveKeys.ts (a test holds the two lists together).
 *
 * The app's own policy (`durableWrite.ts`, `sensitive`) is that a write of
 * one of these FAILS when the encrypted store cannot take it. That only
 * works if "the encrypted store took it" is true: this used to answer a
 * write with success after putting the value in the file as plain text
 * whenever there was no keyring (security review, December 2026).
 */
const SENSITIVE_KEYS = new Set([
  'prayerapp.sync.secret.v1',
  'prayerapp.sync.peers.v1',
  'prayerapp.sync.removed.v1',
]);

/**
 * Is the OS really encrypting? Not on a Linux session with no keyring:
 * there Chromium falls back to `basic_text`, a fixed password compiled
 * into it, and still calls encryption "available".
 */
function protectedStore() {
  if (!safeStorage.isEncryptionAvailable()) return false;
  if (process.platform === 'linux' && typeof safeStorage.getSelectedStorageBackend === 'function') {
    return safeStorage.getSelectedStorageBackend() !== 'basic_text';
  }
  return true;
}

function encrypt(key, value) {
  if (protectedStore()) {
    return { e: safeStorage.encryptString(String(value)).toString('base64') };
  }
  if (SENSITIVE_KEYS.has(key)) {
    throw new Error('No OS keyring: this value is not stored unencrypted');
  }
  // Ordinary records keep the old behaviour: with no keyring they are
  // stored as any other setting in this folder is.
  return { p: String(value) };
}

/**
 * Was this entry stored without real protection? Plain text, or — on
 * Linux — sealed under Chromium's fixed password, which its `v10` prefix
 * says (a keyring's entries are `v11`) whatever backend is in use today.
 */
function weak(entry) {
  if (entry.e == null) return true;
  if (process.platform !== 'linux') return false;
  return Buffer.from(String(entry.e), 'base64').subarray(0, 3).toString('latin1') === 'v10';
}

/**
 * The stored value, or null. A sensitive key that is here unprotected —
 * plain text from a build before this one, or sealed under the fixed
 * password — is deleted and answered as absent: anything that could read
 * this folder could have read or changed it, so it is not an identity to
 * go on using. One sealed by a keyring that is not answering right now is
 * neither read nor deleted: the read fails, and it is there when the
 * keyring is back.
 */
function readSecret(key) {
  const all = secrets.read();
  const entry = all[key];
  if (!entry) return null;
  if (SENSITIVE_KEYS.has(key)) {
    if (weak(entry)) {
      delete all[key];
      secrets.write(all);
      return null;
    }
    if (!protectedStore()) throw new Error('The OS keyring is not available');
  }
  if (entry.e != null) return safeStorage.decryptString(Buffer.from(entry.e, 'base64'));
  return entry.p ?? null;
}

// ── Sync folders: only ones the user picked through our dialog ──────────
const picked = jsonFile('sync-folders.json');
function grantedFolders() {
  return picked.read().folders ?? [];
}
function ownFolder(dir) {
  return contained(roots().data, path.resolve(dir));
}
function folder(handle) {
  const list = grantedFolders();
  if (typeof handle !== 'string' || !list.includes(handle)) throw new Error('no access to that folder');
  // Never the app's own data folder, or a folder in it: the sync calls take
  // a bare file name and would read the secure store by it. The picker
  // refuses one; this holds if the list was ever written another way.
  if (ownFolder(handle)) throw new Error('no access to that folder');
  return handle;
}
/**
 * A file in a sync folder the user granted, by where it IS.
 *
 * The folder is shared with other devices through whatever the user syncs
 * it with, so anything in it may have been put there by someone else —
 * including a link. Checking the name alone (no separator, not `..`) let a
 * link in the folder carry a read, a write or a removal to a file outside
 * it; the path is now held inside the folder by where its links lead, as
 * the data folder's files are (`paths.js`, `contained`), and the reads and
 * writes below do not follow a link at the last step either (security
 * review follow-up, Dec 2026).
 */
function entry(handle, name) {
  if (
    typeof name !== 'string' ||
    name.length === 0 ||
    name === '.' ||
    name === '..' ||
    /[\\/\0]/.test(name)
  ) {
    throw new Error('bad file name');
  }
  const base = folder(handle);
  const file = path.join(base, name);
  if (!contained(base, file) || mainOnly(file)) throw new Error('outside the sync folder');
  return file;
}

/** A file chosen by hand: the phones' limit (SyncFolderModule.kt, SyncFolder.swift). */
const MAX_PICKED_BYTES = 32 * 1024 * 1024;

/** Where the platform has it, open refuses a link at the last step (ELOOP). */
const NOFOLLOW = fs.constants.O_NOFOLLOW ?? 0;

/**
 * The most a file in the sync folder may weigh and still be read: the app's
 * `MAX_ENVELOPE_BYTES` (`src/sync/envelope.ts`), the phones' number too. A
 * real envelope is hundreds of kilobytes.
 */
const MAX_ENVELOPE_BYTES = 16 * 1024 * 1024;

/**
 * The folder is shared, and a file in it is not ours until it has opened as
 * one: refused by its stated size first, then read in chunks that stop at
 * the limit, since a size is only what was true when it was asked.
 */
async function readEntry(handle, name) {
  const fh = await fsp.open(entry(handle, name), fs.constants.O_RDONLY | NOFOLLOW);
  try {
    const tooLarge = () => new Error(`too large: ${name} is over ${MAX_ENVELOPE_BYTES} bytes`);
    if ((await fh.stat()).size > MAX_ENVELOPE_BYTES) throw tooLarge();
    const chunks = [];
    let total = 0;
    for (;;) {
      const chunk = Buffer.allocUnsafe(64 * 1024);
      const { bytesRead } = await fh.read(chunk, 0, chunk.length, null);
      if (bytesRead === 0) break;
      total += bytesRead;
      if (total > MAX_ENVELOPE_BYTES) throw tooLarge();
      chunks.push(chunk.subarray(0, bytesRead));
    }
    return Buffer.concat(chunks, total).toString('utf8');
  } finally {
    await fh.close();
  }
}

/**
 * Written to a temporary file of a random name, created exclusively — a
 * file or a link already at that name makes the write fail rather than be
 * followed — then renamed over the file, which replaces a link there
 * rather than writing through it. A fixed `<name>.tmp` could be planted in
 * the shared folder beforehand as a link to a file outside it.
 */
async function writeEntry(handle, name, contents) {
  const file = entry(handle, name);
  const tmp = path.join(path.dirname(file), `.${name}.${crypto.randomBytes(8).toString('hex')}.tmp`);
  const fh = await fsp.open(tmp, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | NOFOLLOW, 0o600);
  try {
    try {
      await fh.writeFile(String(contents), 'utf8');
    } finally {
      await fh.close();
    }
    await fsp.rename(tmp, file);
  } catch (e) {
    await fsp.rm(tmp, { force: true }).catch(() => undefined);
    throw e;
  }
}

/**
 * The file dialogs' type list: the file's own kind first, then anything.
 * A backup is JSON; without a filter Windows offers "All Files" with no
 * name for what is being saved, and GTK shows every file in the folder.
 */
function fileFilters(ext) {
  const e = String(ext || '').replace(/^\./, '').toLowerCase();
  const kind = e === 'json' ? { name: 'Mihrab backup', extensions: ['json'] } : e ? { name: e.toUpperCase(), extensions: [e] } : null;
  return [...(kind ? [kind] : []), { name: 'All files', extensions: ['*'] }];
}

function register(getWindow) {
  ipcMain.handle('secure:get', (_e, k) => readSecret(String(k)));
  ipcMain.handle('secure:set', (_e, k, v) => {
    const sealed = encrypt(String(k), v);
    const all = secrets.read();
    all[String(k)] = sealed;
    secrets.write(all);
  });
  ipcMain.handle('secure:remove', (_e, k) => {
    const all = secrets.read();
    delete all[k];
    secrets.write(all);
  });
  ipcMain.handle('secure:clear', () => secrets.write({}));

  // Share → "Save as…". One file: a save dialog with the file's name.
  // Several: pick a folder and copy them all in.
  ipcMain.handle('share:saveFiles', async (_e, urls, suggested) => {
    const files = urls.map(u => readable(String(u).replace(/^file:\/\//, '')));
    const win = getWindow() ?? undefined;
    if (files.length === 1) {
      const ext = path.extname(files[0]);
      // The suggestion is a title ("Mihrab backup") or already a file name
      // ("mihrab-backup-2026-11-04.json"): add the file's extension only when
      // it has none, or the backup is offered as "….json.json".
      const safe = suggested ? String(suggested).replace(/[\\/:*?"<>|]/g, '-') : null;
      const name = safe ? (path.extname(safe) ? safe : `${safe}${ext}`) : path.basename(files[0]);
      const { canceled, filePath } = await dialog.showSaveDialog(win, {
        defaultPath: path.join(app.getPath('documents'), name),
        filters: fileFilters(ext),
      });
      if (canceled || !filePath) return null;
      await fsp.copyFile(files[0], filePath);
      return filePath;
    }
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      properties: ['openDirectory', 'createDirectory'],
    });
    if (canceled || !filePaths[0]) return null;
    for (const f of files) await fsp.copyFile(f, path.join(filePaths[0], path.basename(f)));
    return filePaths[0];
  });

  const deliver = async (image, options) => {
    const jpg = options.format === 'jpg' || options.format === 'jpeg';
    const buf = jpg ? image.toJPEG(Math.round((options.quality ?? 1) * 100)) : image.toPNG();
    if (options.result === 'base64') return buf.toString('base64');
    if (options.result === 'data-uri') return `data:image/${jpg ? 'jpeg' : 'png'};base64,${buf.toString('base64')}`;
    const dir = path.join(roots().cache, 'captures');
    await fsp.mkdir(dir, { recursive: true });
    const file = inside(path.join(dir, `capture-${Date.now()}.${jpg ? 'jpg' : 'png'}`));
    await fsp.writeFile(file, buf);
    return file;
  };

  ipcMain.handle('capture:rect', async (_e, rect, options) => {
    const win = getWindow();
    if (!win) throw new Error('no window');
    let image = await win.webContents.capturePage(rect);
    if (options.width && options.height) {
      image = image.resize({ width: Math.round(options.width), height: Math.round(options.height) });
    }
    return deliver(image, options);
  });

  // A card laid out behind the editor (view-shot.js): drawn in a page of its
  // own, at the size of the file, in a window nobody sees.
  ipcMain.handle('capture:markup', async (_e, page, options) => deliver(await drawMarkup(page, options), options));

  let blocker = null;
  ipcMain.handle('power:keepAwake', (_e, on) => {
    if (on && blocker == null) blocker = powerSaveBlocker.start('prevent-display-sleep');
    if (!on && blocker != null) {
      powerSaveBlocker.stop(blocker);
      blocker = null;
    }
  });

  ipcMain.handle('sync:pick', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(getWindow() ?? undefined, {
      title: 'Choose a sync folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (canceled || !filePaths[0]) return null;
    const handle = filePaths[0];
    if (ownFolder(handle)) return null;
    const list = grantedFolders();
    if (!list.includes(handle)) picked.write({ folders: [...list, handle] });
    return { handle, label: path.basename(handle) || handle, kind: 'folder' };
  });
  ipcMain.handle('sync:hasAccess', async (_e, handle) => {
    if (!grantedFolders().includes(handle)) return false;
    try {
      await fsp.access(handle, fs.constants.R_OK | fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('sync:list', async (_e, handle) => {
    // Plain files only: a link is not listed, so it is never asked for.
    const names = await fsp.readdir(folder(handle), { withFileTypes: true });
    return names.filter(n => n.isFile()).map(n => n.name);
  });
  ipcMain.handle('sync:read', (_e, handle, name) => readEntry(handle, name));
  ipcMain.handle('sync:write', async (_e, handle, name, contents) => {
    await writeEntry(handle, name, contents);
    return true;
  });
  ipcMain.handle('sync:remove', async (_e, handle, name) => {
    // `rm` removes a link itself, never what it points at; `entry` has
    // already refused one that leads out of the folder.
    await fsp.rm(entry(handle, name), { force: true });
    return true;
  });
  ipcMain.handle('sync:pickFile', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(getWindow() ?? undefined, {
      properties: ['openFile'],
      // What the app opens through here is a backup or a mosque's timetable;
      // any file can still be chosen, and one that is neither is answered in
      // the app.
      filters: [{ name: 'JSON, CSV', extensions: ['json', 'csv'] }, ...fileFilters('')],
    });
    if (canceled || !filePaths[0]) return null;
    // The size before the read, as the phones do: a mis-click on a film
    // is not read into memory to find out it is too large (security
    // review follow-up, Dec 2026). Returned, not thrown: an error's
    // `code` does not survive IPC, and the app words this case itself.
    const { size } = await fsp.stat(filePaths[0]);
    if (size > MAX_PICKED_BYTES) return { tooLarge: true, size };
    const buf = await fsp.readFile(filePaths[0]);
    if (buf.length > MAX_PICKED_BYTES) return { tooLarge: true, size: buf.length };
    return { name: path.basename(filePaths[0]), base64: buf.toString('base64') };
  });
}

module.exports = { register };

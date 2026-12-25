/**
 * What the app keeps in the browser and on Windows and Linux: IndexedDB,
 * with `localStorage`'s own face on it.
 *
 * WHY. `localStorage` holds five megabytes, all of it. A year of prayer
 * times, the logs and the reader's marks come near that, and past it every
 * write is refused: the times had to be thrown away to make room for a log.
 * IndexedDB holds what the disk does.
 *
 * HOW. Everything is read into memory once, before the app starts, and
 * `window.localStorage` is answered from there — so nothing in src/, and
 * neither of the two libraries that read `localStorage`, is changed. A write
 * is in memory at once and in the database a moment later. If the page goes
 * away in that moment, what had not landed is left in the real
 * `localStorage` (`JOURNAL`) and taken up by the next start.
 *
 * THE MOVE. The first start finds no marker in the database and copies all of
 * `localStorage` into it, in one transaction with the marker: it happens
 * whole or not at all. It is read back and compared before it is believed.
 * The old copy is left as it was for one release, so the version before this
 * one still opens on it; only what the reader deletes is deleted there too.
 *
 * WITHOUT. A browser that has no IndexedDB, or refuses it (some private
 * windows do), goes on with `localStorage` as before.
 *
 * A write that fails twice is told to the page (`onFail`), which says so.
 * Open tabs tell each other of every change.
 */
const DB = 'mihrab-store';
const TABLE = 'kv';
/** In the same table; no key of the app's begins with this. */
const MOVED = '\u0000moved';
export const JOURNAL = 'mihrab.store.journal';
const RETRY_MS = 1500;

const asked = request =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
const done = tx =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(undefined);
    tx.onabort = () => reject(tx.error ?? new Error('aborted'));
    tx.onerror = () => reject(tx.error);
  });

function open(idb) {
  const request = idb.open(DB, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(TABLE);
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('blocked'));
  });
}

async function readAll(db) {
  const table = db.transaction(TABLE, 'readonly').objectStore(TABLE);
  const [keys, values] = await Promise.all([asked(table.getAllKeys()), asked(table.getAll())]);
  return new Map(keys.map((k, i) => [k, values[i]]));
}

async function write(db, changes) {
  const tx = db.transaction(TABLE, 'readwrite');
  const table = tx.objectStore(TABLE);
  for (const [k, v] of changes) {
    if (v === null) table.delete(k);
    else table.put(v, k);
  }
  await done(tx);
}

async function move(db, old) {
  const all = new Map();
  for (let i = 0; i < old.length; i++) {
    const k = old.key(i);
    if (k !== JOURNAL) all.set(k, old.getItem(k));
  }
  await write(db, [...all, [MOVED, String(all.size)]]);
  const back = await readAll(db);
  for (const [k, v] of all) if (back.get(k) !== v) throw new Error(`the copy of ${k} is not the same`);
  return back;
}

/**
 * The store, or null where there is no database to keep it in.
 * `old` is the browser's own localStorage; `channel` a BroadcastChannel.
 */
export async function createStore({ idb, old, channel, onFail = (/** @type {unknown} */ _e) => {}, wait = ms => new Promise(r => setTimeout(r, ms)) }) {
  let db;
  let memory;
  try {
    db = await open(idb);
    memory = await readAll(db);
    if (!memory.has(MOVED)) memory = await move(db, old);
  } catch {
    db?.close();
    return null;
  }
  memory.delete(MOVED);

  /** Not in the database yet, newest value per key; null is a deletion. */
  let pending = new Map();
  let writing = null;
  let flying = new Map();
  const flush = () => {
    writing ??= (async () => {
      while (pending.size) {
        flying = pending;
        pending = new Map();
        for (let tries = 0; ; tries++) {
          try {
            await write(db, flying);
            break;
          } catch (e) {
            if (tries === 0) {
              await wait(RETRY_MS);
              continue;
            }
            // Kept in memory, and tried again with the next write.
            pending = new Map([...flying, ...pending]);
            flying = new Map();
            onFail(e);
            return;
          }
        }
        flying = new Map();
      }
    })().finally(() => {
      writing = null;
    });
    return writing;
  };
  const change = (k, v, tell = true) => {
    if (v === null) memory.delete(k);
    else memory.set(k, v);
    pending.set(k, v);
    if (tell) channel?.postMessage([k, v]);
    void flush();
  };
  if (channel) {
    channel.onmessage = ({ data: [k, v] }) => {
      if (v === null) memory.delete(k);
      else memory.set(k, v);
    };
  }

  // What the last page left on its way out.
  try {
    const left = old.getItem(JOURNAL);
    if (left) for (const [k, v] of JSON.parse(left)) change(k, v);
  } catch {
    // Not readable: nothing to take up.
  }
  await flush();
  if (!pending.size) old.removeItem(JOURNAL);

  const forget = k => {
    try {
      old.removeItem(k);
    } catch {
      // A store that cannot be written holds nothing of ours either.
    }
  };
  const face = {
    getItem: k => memory.get(String(k)) ?? null,
    setItem: (k, v) => change(String(k), String(v)),
    removeItem: k => {
      if (memory.has(String(k))) change(String(k), null);
      forget(String(k));
    },
    clear: () => {
      for (const k of [...memory.keys()]) change(k, null);
      old.clear();
    },
    key: i => [...memory.keys()][i] ?? null,
    get length() {
      return memory.size;
    },
  };
  return {
    // Its keys are its properties, as the browser's are (`Object.keys`).
    face: new Proxy(face, {
      get: (t, k) => (k in t ? t[k] : (memory.get(k) ?? undefined)),
      ownKeys: () => [...memory.keys()],
      has: (t, k) => k in t || memory.has(k),
      getOwnPropertyDescriptor: (_t, k) => (memory.has(k) ? { value: memory.get(k), enumerable: true, configurable: true, writable: true } : undefined),
    }),
    /** The page is going: what has not landed is written down where it can be at once. */
    leave: () => {
      const open_ = new Map([...flying, ...pending]);
      if (!open_.size) return;
      try {
        old.setItem(JOURNAL, JSON.stringify([...open_]));
      } catch {
        // Too large for what is left of localStorage: the database has it in hand.
      }
    },
    settled: async () => {
      while (writing) await writing;
    },
  };
}

let opening = null;

/** Before anything reads `localStorage`. Never fails: without it, things are as they were. */
export function openStore() {
  opening ??= (async () => {
    try {
      const store = await createStore({
        idb: window.indexedDB,
        old: window.localStorage,
        channel: typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DB),
        onFail: e => {
          window.dispatchEvent(new CustomEvent('mihrab-store-failed', { detail: String(e) }));
        },
      });
      if (!store) return;
      Object.defineProperty(window, 'localStorage', { configurable: true, value: store.face });
      window.addEventListener('pagehide', store.leave);
      window.__mihrabStore = store;
    } catch {
      // As before: the browser's own.
    }
  })();
  return opening;
}

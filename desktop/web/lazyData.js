/**
 * The app's large tables, fetched apart from the bundle (../lazy-data-loader.js).
 *
 * The app reads a table the way it reads any other value: now, not in a
 * while. So a table is brought in ahead of being read, in this order:
 *
 *   1. before the app starts: the ones its last start read, or on a first
 *      visit the reader's language;
 *   2. once the first screen is drawn: all the others, one at a time, as
 *      text (a table nobody reads is never turned into objects);
 *   3. if one is read before it has arrived: at once, holding the page for
 *      the moment that takes. That is the price of being early, and it is
 *      paid once: the next start knows the table is wanted (1).
 *
 * A prayer time never waits on the third way failing: with no network and no
 * copy the read throws, as a missing module would, and what was stored is
 * what Today draws.
 */
/* global __webpack_public_path__ */
const REMEMBER = 'mihrab.web.tables';
/** How long after the start a table read still counts as part of it. */
const START_MS = 8000;

/** Small, and read by every start whoever the reader is. */
const EVERY_START = ['moroccoCities', 'norwayPlaces', 'pages', 'riyad', 'daily-list'];
/** What a place is found by: wanted the moment the reader says where they are. */
const PLACES = ['countryShapes', 'northAmericaShape', 'norwayShape'];

/** Fetched, and not read yet: text. */
const texts = new Map();
/** Read: the table itself, one object for everyone, as a module is. */
const tables = new Map();
/** Being fetched: a promise of the text. */
const coming = new Map();
/** Read while starting, by their names without the hash. */
const early = new Set();
let startedAt = 0;

const url = file => `${__webpack_public_path__}${file}`;
/** `data/sv.1a2b3c4d.json` → `sv`: what a table is called from one build to the next. */
const nameOf = file => file.slice('data/'.length).replace(/\.[0-9a-f]{8}\.json$/, '');

function readNow(file) {
  // Synchronous on purpose, and only here: see 3 above.
  const req = new XMLHttpRequest();
  req.open('GET', url(file), false);
  req.send();
  if (req.status !== 200 || !req.responseText) throw new Error(`table ${file}: HTTP ${req.status}`);
  return req.responseText;
}

/** The table, now. */
export function data(file) {
  let table = tables.get(file);
  if (table === undefined) {
    let text = texts.get(file);
    if (text === undefined) {
      text = readNow(file);
      waits.push(nameOf(file));
    }
    table = JSON.parse(text);
    texts.delete(file);
    tables.set(file, table);
    if (startedAt && Date.now() - startedAt < START_MS) {
      early.add(nameOf(file));
      remember();
    }
  }
  return table;
}

/** Tables that held the page (3): for the tests, and for a look in the console. */
export const waits = [];
if (typeof window !== 'undefined') window.__mihrabTables = { waits, tables, texts };

function bring(file) {
  if (texts.has(file) || tables.has(file)) return Promise.resolve();
  let p = coming.get(file);
  if (!p) {
    p = fetch(url(file))
      .then(r => {
        if (!r.ok) throw new Error(`table ${file}: HTTP ${r.status}`);
        return r.text();
      })
      .then(text => {
        if (!tables.has(file)) texts.set(file, text);
      })
      .finally(() => coming.delete(file));
    coming.set(file, p);
  }
  return p;
}

let saving = null;
function remember() {
  if (saving) return;
  saving = setTimeout(() => {
    saving = null;
    try {
      localStorage.setItem(REMEMBER, JSON.stringify([...early]));
    } catch {
      // Not kept: the next start fetches them as it goes.
    }
  }, 1500);
}

function wanted() {
  try {
    const kept = JSON.parse(localStorage.getItem(REMEMBER));
    if (Array.isArray(kept) && kept.length) return kept;
  } catch {
    // A first visit, or a store that cannot be read.
  }
  return [...(navigator.languages ?? [navigator.language ?? '']).map(l => l.split('-')[0]), ...EVERY_START];
}

let index = null;

/** 1: before the app starts. Never fails: what did not come is read when it is needed. */
export async function bringFirst() {
  try {
    const r = await fetch(url('data/index.json'));
    index = Object.keys(await r.json());
  } catch {
    index = [];
  }
  const names = new Set(wanted());
  await Promise.all(index.filter(f => names.has(nameOf(f))).map(f => bring(f).catch(() => undefined)));
  startedAt = Date.now();
}

/** 2, at once: the outlines a place is found by. */
export const bringPlaces = () => bringAll((index ?? []).filter(f => PLACES.includes(nameOf(f))));

/** 2: once the app is up. */
export const bringRest = () => bringAll(index ?? []);

async function bringAll(files) {
  for (const file of files) {
    try {
      await bring(file);
    } catch {
      // Offline, or the page is going away: read when it is needed.
    }
  }
}

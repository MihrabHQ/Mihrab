/**
 * Mihrab Web without a network.
 *
 * The page and everything it is built from are kept in the browser after the
 * first visit, so prayer times, the Qur'an's text and the settings open on a
 * plane as they do at home.
 *
 *   The page itself   the network's (and the list of its tables), so a new version is seen at once; the
 *                     kept one when there is no network
 *   The app's files   the kept ones: each has its content's hash in its name,
 *                     so a name never means two things
 *   files/            the network's (the muṣḥaf's fonts, the hadith packs —
 *                     their names stay when their contents change); what has
 *                     been read before when there is no network
 *
 * A new version's worker waits until the pages of the old one are closed: an
 * open page may still fetch its own pieces, and they are kept for it.
 *
 * Nothing is reported to anyone: this file fetches from the page's own
 * address and nowhere else.
 */
/* global __BUILD__, __SHELL__, __PIECES__ */
const APP = `mihrab-app-${__BUILD__}`;
const FILES = 'mihrab-files';
const SHELL = __SHELL__;
const PIECES = __PIECES__;
/** A file kept from files/ is at most this large: the recitation model is not kept. */
const FILE_MAX = 12 * 1024 * 1024;

const here = new URL('./', self.location.href);
const at = name => new URL(name, here).href;
const ours = new Set([...SHELL, ...PIECES].map(at));

/**
 * The app's own pages, by the first word of their path
 * (src/navigation/linking.ts; __tests__/webWorkerKeepsToItsPages.test.ts
 * holds the two together).
 *
 * This worker is registered where the app is served, and at the root of a
 * host that is every address under it: other sites live in folders there
 * (the methods' documentation, the package repository's pages). A
 * navigation to one of them is not this worker's to answer, with the
 * network's page or with the app's kept one. So it answers for these and
 * leaves every other address to the browser.
 */
const PAGES = new Set([
  '',
  'index.html',
  'card',
  'dev',
  'dhikr',
  'downloads',
  'duas',
  'fasting',
  'find',
  'hadith',
  'help',
  'hifz',
  'khatmah',
  'log',
  'month',
  'qibla',
  'quran',
  'read',
  'settings',
  'sync',
  'tajweed',
  'tasbih',
  'tilawah',
  'today',
  'widgets',
]);
const page = url => PAGES.has(url.pathname.slice(here.pathname.length).split('/')[0]);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(APP).then(c => c.addAll(SHELL.map(at))));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('mihrab-app-') && name !== APP) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

/** The page is up and idle: keep the rest. One at a time, and only what is not here. */
self.addEventListener('message', event => {
  if (event.data !== 'keep') return;
  event.waitUntil(
    (async () => {
      // The list of what files/ holds was read before this worker was here.
      const list = at('files/index.json');
      const files = await caches.open(FILES);
      if (!(await files.match(list))) await file(new Request(list)).catch(() => undefined);
      // The Qur'an's text, every surah: under a megabyte on the way.
      const held = await files.match(list);
      const surahs = held ? Object.keys(await held.json()).filter(n => n.startsWith('bundle/quran/surahs/')) : [];
      for (const name of surahs) {
        const url = at(`files/${name}`);
        if (!(await files.match(url)) && !(await file(new Request(url)).catch(() => null))) return;
      }
      const cache = await caches.open(APP);
      for (const name of PIECES) {
        // Pictures and sounds are kept as they are shown and played.
        if (!/\.(js|json|ttf)$/.test(name)) continue;
        if (await cache.match(at(name))) continue;
        try {
          const r = await fetch(at(name));
          if (r.ok) await cache.put(at(name), r);
        } catch {
          return; // The network went: the next visit goes on from here.
        }
      }
    })(),
  );
});

async function kept(request) {
  const cache = await caches.open(APP);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  const r = await fetch(request);
  if (r.ok) await cache.put(request.url, r.clone());
  return r;
}

/** The network's, or the kept one under this name. */
async function fresh(request, name) {
  try {
    return await fetch(request);
  } catch (e) {
    const hit = await (await caches.open(APP)).match(at(name));
    if (hit) return hit;
    throw e;
  }
}

async function file(request) {
  const cache = await caches.open(FILES);
  try {
    const r = await fetch(request);
    if (r.status === 200 && Number(r.headers.get('content-length') ?? 0) <= FILE_MAX) {
      await cache.put(request.url, r.clone()).catch(() => undefined);
    }
    return r;
  } catch (e) {
    const hit = await cache.match(request.url);
    if (hit) return hit;
    throw e;
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== here.origin || !url.pathname.startsWith(here.pathname)) return;
  if (request.mode === 'navigate') {
    if (page(url)) event.respondWith(fresh(request, 'index.html'));
  }
  // The list of the tables has no hash in its name: a new version's page asks
  // the old worker for it.
  else if (url.href === at('data/index.json')) event.respondWith(fresh(request, 'data/index.json'));
  else if (ours.has(url.href)) event.respondWith(kept(request));
  else if (url.pathname.startsWith(`${here.pathname}files/`)) event.respondWith(file(request));
});

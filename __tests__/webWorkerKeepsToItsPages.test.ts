/**
 * Mihrab Web's service worker answers for the app's own pages and no others
 * (security review, December 2026).
 *
 * Mihrab Web is served from the root of its host, and other sites are served
 * from folders of the same host (the mihrab-methods documentation, the
 * package repository's pages). A worker registered at the root is asked for
 * every navigation under it, theirs included, and answered them all: with
 * the network's page, or the app's own kept page when there was no network.
 * It has no business with them. It now answers a navigation only where the
 * first word of the path is one of the app's own, and the list of those is
 * held here to the app's routes, so a new page is not left without its
 * offline copy.
 *
 * This does not make the other sites strangers to the app: they are the
 * same origin, and can still read what it stores. Only an address of its
 * own does that, and that is not decided here.
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { linking } from '../src/navigation/linking';

const source = fs.readFileSync(path.join(__dirname, '../desktop/web/webapp/sw.js'), 'utf8');

type Screens = Record<string, string | { path?: string; screens?: Screens }>;
/** The first word of every path the app has a page at. */
function heads(screens: Screens, into = new Set<string>()): Set<string> {
  for (const entry of Object.values(screens)) {
    const own = typeof entry === 'string' ? entry : entry.path ?? '';
    if (own) into.add(own.split('/')[0]);
    else if (typeof entry !== 'string' && entry.screens) heads(entry.screens, into);
  }
  return into;
}

/** The worker, with a browser's globals stood in for, and the answers it gave. */
function worker(base = '/') {
  const listeners: Record<string, (event: any) => void> = {};
  const self = { location: { href: `https://mihrabhq.github.io${base}sw.js` }, addEventListener: (name: string, f: (event: any) => void) => (listeners[name] = f) };
  const context = vm.createContext({ self, URL, Set, Request: class {}, caches: {}, fetch: () => new Promise(() => {}), __SHELL__: ['index.html'], __PIECES__: ['main.abc.js'], __BUILD__: 'test' });
  vm.runInContext(`${source}\n;globalThis.PAGES = PAGES;`, context);
  const answers = (address: string, mode = 'navigate') => {
    let answered = false;
    listeners.fetch({ request: { method: 'GET', mode, url: `https://mihrabhq.github.io${address}`, headers: { has: () => false } }, respondWith: (r: Promise<unknown>) => { answered = true; void Promise.resolve(r).catch(() => undefined); } });
    return answered;
  };
  return { answers, pages: (context as any).PAGES as Set<string> };
}

describe("Mihrab Web's worker", () => {
  it('knows every page of the app, and nothing that is not one', () => {
    const app = heads((linking.config as { screens: Screens }).screens);
    // Paths from before the Dhikr tab, still sent (withDhikrAliases); the khatmah's sheet
    // (withKhatmahAlias); the first page; its file.
    const also = ['tasbih', 'duas', 'khatmah', '', 'index.html'];
    expect([...worker().pages].sort()).toEqual([...new Set([...app, ...also])].sort());
  });

  it("answers for the app's pages", () => {
    const { answers } = worker();
    for (const address of ['/', '/quran', '/read/2', '/settings', '/dhikr/tasbih', '/month?share=1', '/index.html']) expect([address, answers(address)]).toEqual([address, true]);
  });

  it('leaves the other sites of its host to the browser', () => {
    const { answers } = worker();
    for (const address of ['/mihrab-methods/', '/mihrab-methods/api.html', '/mihrab-methods/guide', '/packages/', '/packages/index.html', '/Mihrab/', '/anything-new/']) {
      expect([address, answers(address)]).toEqual([address, false]);
    }
  });

  it('still keeps its own files, and its files/ folder', () => {
    const { answers } = worker();
    expect(answers('/main.abc.js', 'no-cors')).toBe(true);
    expect(answers('/files/bundle/quran/surahs/1.json', 'cors')).toBe(true);
    expect(answers('/mihrab-methods/files/x.json', 'cors')).toBe(false);
    expect(answers('/mihrab-methods/main.abc.js', 'no-cors')).toBe(false);
  });

  it('does the same under a path of its own', () => {
    const { answers } = worker('/web/');
    expect(answers('/web/quran')).toBe(true);
    expect(answers('/web/')).toBe(true);
    expect(answers('/quran')).toBe(false);
    expect(answers('/web/other-site/')).toBe(false);
  });
});

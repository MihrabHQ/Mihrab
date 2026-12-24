/**
 * Mihrab Web in pieces (desktop/lazy-data-loader.js, lazy-screens-loader.js,
 * web/lazyData.js, web/plainFetch.js): the rules the browser build rests on.
 * What a first visit weighs and whether the page opens offline is measured in
 * real browsers by desktop/scripts/web-check.js.
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { transformSync } from '@babel/core';

const root = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const { SCREEN } = require('../desktop/lazy-screens-loader.js');
const dataLoader = require('../desktop/lazy-data-loader.js');

/** A module of desktop/web, with the browser it finds given to it. */
function load(file: string, globals: Record<string, unknown>) {
  const { code } = transformSync(read(file), { filename: path.join(root, file), presets: [['@babel/preset-env', { targets: { node: 'current' } }]], babelrc: false, configFile: false })!;
  const module = { exports: {} as Record<string, any> };
  vm.runInNewContext(code!, { module, exports: module.exports, require, console, URL, Date, ...globals });
  return module.exports;
}

describe('the screens', () => {
  const files = ['src/navigation/MainTabs.tsx', 'src/navigation/RootNavigator.tsx', 'src/screens/settings/subpages.tsx'];
  it.each(files)('%s names every lazily required screen in the shape the loader reads', f => {
    const src = read(f);
    // Any `require` of a screen in these files is a piece of its own…
    const required = [...src.matchAll(/require\('(\.[^']+)'\)/g)].map(m => m[1]);
    const split = [...src.matchAll(SCREEN)].map(m => m[1]);
    expect(split.length).toBeGreaterThan(3);
    expect(split).toEqual(required);
  });
});

describe('the tables', () => {
  const run = (source: string, options: object) => {
    const emitted: Record<string, string> = {};
    const code = dataLoader.call(
      { getOptions: () => options, resourcePath: '/app/src/data/places.json', emitFile: (n: string, t: string) => (emitted[n] = t) },
      source,
    );
    return { code, emitted };
  };

  it('an import reads the table when it is used, not when the module loads', () => {
    const { code, emitted } = run('{ "a": [1, 2] }', { esm: true });
    const [name] = Object.keys(emitted);
    expect(name).toMatch(/^data\/places\.[0-9a-f]{8}\.json$/);
    expect(emitted[name]).toBe('{"a":[1,2]}');
    let asked = 0;
    const exports: { default?: unknown } = {};
    vm.runInNewContext(code, { exports, require: () => ({ data: (n: string) => (asked++, JSON.parse(emitted[n])) }) });
    expect(asked).toBe(0);
    expect(exports.default).toEqual({ a: [1, 2] });
    expect(asked).toBe(1);
  });

  it('reads the generated release notes as the table they are', () => {
    const { emitted } = run(read('src/polish/releaseNotes.generated.ts'), { esm: false, named: 'RELEASE_NOTES' });
    const { RELEASE_NOTES } = require('../src/polish/releaseNotes.generated');
    expect(JSON.parse(Object.values(emitted)[0])).toEqual(JSON.parse(JSON.stringify(RELEASE_NOTES)));
  });
});

describe('when a table is fetched', () => {
  const FILES: Record<string, string> = { 'data/sv.11111111.json': '{"hej":1}', 'data/shapes.22222222.json': '[1]', 'data/pages.33333333.json': '[2]' };
  const world = (kept: string[] | null, down: string[] = []) => {
    const asked: string[] = [];
    const now: string[] = [];
    const store: Record<string, string> = kept ? { 'mihrab.web.tables': JSON.stringify(kept) } : {};
    const files: Record<string, string> = { ...FILES, 'data/index.json': JSON.stringify(Object.fromEntries(Object.keys(FILES).map(f => [f, 1]))) };
    const m = load('desktop/web/lazyData.js', {
      __webpack_public_path__: '/',
      navigator: { languages: ['sv-SE', 'en'] },
      localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v) },
      setTimeout: (f: () => void) => (f(), 1),
      fetch: async (u: string) => {
        asked.push(u.slice(1));
        if (down.includes(u.slice(1))) throw new Error('offline');
        return { ok: true, json: async () => JSON.parse(files[u.slice(1)]), text: async () => files[u.slice(1)] };
      },
      XMLHttpRequest: class {
        status = 200;
        responseText = '';
        u = '';
        open(_m: string, u: string, async: boolean) {
          expect(async).toBe(false);
          this.u = u.slice(1);
        }
        send() {
          now.push(this.u);
          if (down.includes(this.u)) throw new Error('offline');
          this.responseText = files[this.u];
        }
      },
    });
    return { m, asked, now, store };
  };

  it('a first visit brings the reader’s language, and what every start reads', async () => {
    const { m, asked, now } = world(null);
    await m.bringFirst();
    expect(asked).toEqual(['data/index.json', 'data/sv.11111111.json', 'data/pages.33333333.json']);
    expect(m.data('data/sv.11111111.json')).toEqual({ hej: 1 });
    expect(now).toEqual([]);
  });

  it('a table read before it has come is read on the spot, once, and brought first the next time', async () => {
    const { m, now, store } = world(null);
    await m.bringFirst();
    const a = m.data('data/shapes.22222222.json');
    expect(m.data('data/shapes.22222222.json')).toBe(a);
    expect(now).toEqual(['data/shapes.22222222.json']);
    expect(JSON.parse(store['mihrab.web.tables'])).toEqual(['shapes']);
    const next = world(['shapes']);
    await next.m.bringFirst();
    expect(next.asked).toEqual(['data/index.json', 'data/shapes.22222222.json']);
  });

  it('the rest comes afterwards, without being turned into objects', async () => {
    const { m, now } = world(null);
    await m.bringFirst();
    await m.bringRest();
    m.data('data/shapes.22222222.json');
    expect(now).toEqual([]);
  });

  it('a table that does not come stops neither the start nor the others', async () => {
    const { m, asked } = world(null, ['data/sv.11111111.json']);
    await m.bringFirst();
    await m.bringRest();
    expect(asked).toContain('data/shapes.22222222.json');
    expect(() => m.data('data/sv.11111111.json')).toThrow('offline');
  });
});

describe('what a page may send', () => {
  const { plainRequest } = load('desktop/web/plainFetch.js', { Headers });
  it('neither names itself nor asks for a fresh copy by header: GitHub refuses the question', () => {
    const r = plainRequest({ method: 'GET', headers: { 'User-Agent': 'Mihrab', 'cache-control': 'no-cache', Accept: 'application/json' } });
    expect([...r.headers.keys()]).toEqual(['accept']);
    expect(r).toMatchObject({ method: 'GET', cache: 'no-cache' });
    expect(plainRequest(undefined)).toBeUndefined();
  });
  it('is installed before the app asks for anything, in the browser and on the desktop', () => {
    expect(read('desktop/web/index.js')).toMatch(/installPlainFetch\(\);[\s\S]*bringFirst\(\)/);
  });
});

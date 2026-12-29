#!/usr/bin/env node
/**
 * Mihrab Web in real browsers: what a first visit costs, that the pieces
 * arrive, and that the page opens again with no network.
 *
 *   npx rspack build --mode production --env web
 *   node scripts/web-check.ts [chromium|firefox|webkit …] [--files <site>/files] [--shots <dir>]
 *
 * --files  the preloaded tree of a built site (build-web.ts), for the muṣḥaf's
 *          fonts; without it the app has none and the Quran page says so.
 *
 * Serves build/web on this machine, gzipped as GitHub Pages does, and counts
 * what goes over the wire until Today is drawn. Fails above FIRST_MAX, on an
 * error in the page, and on a tab that does not open.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import zlib from 'zlib';
import playwright from 'playwright-core';

const args = process.argv.slice(2);
const opt = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const engines = args.filter(a => ['chromium', 'firefox', 'webkit'].includes(a));
const files = opt('--files');
const shots = opt('--shots');
const ROOT = path.join(import.meta.dirname, '..', 'build', 'web');
/** The first visit's scripts and tables, gzipped, bytes. */
const FIRST_MAX = 1.5e6;

const TYPES: any = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', webp: 'image/webp', png: 'image/png', wasm: 'application/wasm', ttf: 'font/ttf' };
const sent: { p: string; bytes: number; at: number; }[] = [];
const zipped = new Map<any, any>();
let delay = 0;

function serve(req: { url: string | URL; method: string; }, res: { writeHead: (arg0: number, arg1: { 'content-type': any; 'cache-control': string; }) => void; end: (arg0: NonSharedBuffer | undefined) => void; }) {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const inFiles = files && p.startsWith('/files/');
  let f = inFiles ? path.join(files, p.slice(7)) : path.join(ROOT, p === '/' ? 'index.html' : p);
  let status = 200;
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    f = path.join(ROOT, '404.html');
    status = 404;
  }
  const type = TYPES[path.extname(f).slice(1)] ?? 'application/octet-stream';
  let body = fs.readFileSync(f);
  const headers: any = { 'content-type': type, 'cache-control': 'max-age=600' };
  if (/text|json/.test(type)) {
    if (!zipped.has(f)) zipped.set(f, zlib.gzipSync(body));
    body = zipped.get(f);
    headers['content-encoding'] = 'gzip';
  }
  headers['content-length'] = body.length;
  sent.push({ p, bytes: body.length, at: Date.now() });
  setTimeout(() => {
    res.writeHead(status, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  }, delay);
}

async function check(engine: string) {
  const failures = [];
  const say = (...a: string[]) => console.log(`[${engine}]`, ...a);
  const server: any = http.createServer(serve as any);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://localhost:${server.address().port}`;
  const browser: any = await (playwright as any)[engine].launch();
  const ctx = await browser.newContext({
    viewport: { width: 1100, height: 900 },
    locale: opt('--locale') ?? 'en-US',
    geolocation: { latitude: 59.33, longitude: 18.07 },
    ...(engine === 'chromium' ? { permissions: ['geolocation'] } : {}),
  });
  // Every piece, those of pages not opened here too, is code this browser can read.
  const reader = await browser.newPage();
  for (const f of fs.readdirSync(ROOT).filter(n => n.endsWith('.js'))) {
    const wrong = await reader.evaluate((src: string) => {
      try {
        // oxlint-disable-next-line no-new-func -- read, never run; the text is our own build
        new Function(src);
        return null;
      } catch (e) {
        return String(e);
      }
    }, fs.readFileSync(path.join(ROOT, f), 'utf8'));
    if (wrong) failures.push(`${f} cannot be read: ${wrong}`);
  }
  await reader.close();
  const page: any = await ctx.newPage();
  let online = true;
  // WebKit reports a fetch that found no network as an error of the page.
  // The same for a service that turned the machine away (AlAdhan's 429 has no
  // CORS header; CI's machines share an address): theirs, not the page's. Our
  // own hosts are not on this list: a refusal there is how Safari never got
  // the live feed.
  const THEIRS = /cannot load https?:\s?\/+(api\.aladhan\.com|ipwho\.is)\//;
  page.on('pageerror', (e: any) => {
    const said = String(e);
    if (THEIRS.test(said) || (!online && /cannot load|Load failed|NetworkError/.test(said))) return;
    failures.push(`error in the page: ${said.slice(0, 200)}`);
  });
  const shot = (n: string) => shots && page.screenshot({ path: path.join(shots, `${engine}-${n}.png`) });
  const up = () => page.waitForFunction(() => (document.getElementById('root')?.innerText.trim().length ?? 0) > 40 && !document.getElementById('loading'), null, { timeout: 60_000 });
  const tables = () => page.evaluate(() => ({ waits: (window as any).__mihrabTables.waits, here: (window as any).__mihrabTables.texts.size + (window as any).__mihrabTables.tables.size }));
  try {
    // As a version without the store left it. (A page of no script, once.)
    await page.route('**/before', (r: { fulfill: (arg0: { contentType: string; body: string; }) => { fulfill: (arg0: { contentType: string; body: string; }) => any; }; }) => r.fulfill({ contentType: 'text/html', body: '' }));
    await page.goto(`${base}/before`);
    await page.evaluate(() => localStorage.setItem('before.the.move', 'y'.repeat(1_000_000)));
    sent.length = 0;
    delay = 40;
    const t0 = Date.now();
    await page.goto(base);
    await up();
    const first = sent.filter(s => /\.(js|json|html)$|^\/$/.test(s.p) && !s.p.startsWith('/files/'));
    const bytes = first.reduce((n, s) => n + s.bytes, 0);
    say(`first screen after ${Date.now() - t0} ms, ${(bytes / 1e6).toFixed(2)} MB in ${first.length} files`);
    say('tables that held the page:', (await tables()).waits.join(' ') || 'none');
    if (bytes > FIRST_MAX) failures.push(`the first visit is ${(bytes / 1e6).toFixed(2)} MB`);
    await shot('1-first');
    delay = 0;

    // Through the welcome, by its buttons.
    const next = page.getByText(/^(Yes, that.s right|Continue|Next|Skip|Not now|Get started|Done|Maybe later|Start|Got it)$/);
    for (let i = 0, idle = 0; i < 40 && idle < 4; i++) {
      const there = await next.last().isVisible().catch(() => false);
      idle = there ? 0 : idle + 1;
      if (there) await next.last().click({ timeout: 2000 }).catch(() => undefined);
      await page.waitForTimeout(700);
      await shot(`1-welcome-${i}`);
    }
    await page.waitForTimeout(1500);
    await shot('2-today');
    say('text:', (await page.evaluate(() => document.getElementById('root')!.innerText)).replace(/\s+/g, ' ').slice(0, 160));

    // The store (web/store.js): what a version before it left is taken over,
    // it holds more than localStorage does, and a page closed in the middle
    // of a write has written.
    const has = (k: string, n: number) => page.evaluate(([key]: any) => localStorage.getItem(key)?.length ?? 0, [k]).then((l: number) => l === n || failures.push(`the store: ${k} is ${l}, not ${n}`));
    if (!(await page.evaluate(() => !!(window as any).__mihrabStore))) failures.push('the store did not open');
    await has('before.the.move', 1_000_000);
    await page.evaluate(() => {
      for (let i = 0; i < 12; i++) localStorage.setItem(`big.${i}`, 'x'.repeat(1_000_000));
    });
    await page.evaluate(() => (window as any).__mihrabStore.settled());
    await page.evaluate(() => {
      localStorage.setItem('last.word', 'Fajr');
      location.reload();
    });
    await page.waitForTimeout(500);
    await up();
    await has('big.11', 1_000_000);
    await has('last.word', 4);

    // Everything fetched, everything kept.
    await page.waitForFunction(() => (window as any).__mihrabTables.texts.size + (window as any).__mihrabTables.tables.size > 70, null, { timeout: 90_000 }).catch(() => failures.push('the tables did not all arrive'));
    await page
      .waitForFunction(
        async () => {
          for (const n of await caches.keys()) if (n.startsWith('mihrab-app-') && (await (await caches.open(n)).keys()).length > 120) return true;
          return false;
        },
        null,
        { timeout: 90_000, polling: 1000 },
      )
      .catch(() => failures.push('the page did not keep itself'));

    const TABS = ['Today', 'Quran', 'Hadith', 'Dhikr', 'Log'];
    // The bar at the window's side, or along its foot in a narrow one: the page
    // has headings of the same names.
    const tab: any = (name: string) => page.getByRole('tab', { name, exact: true }).first();
    if (!(await tab('Hadith').count())) failures.push('the welcome did not end on Today');
    const round = async (what: string) => {
      for (const name of TABS) {
        await tab(name).click({ timeout: 5000 });
        await page.waitForTimeout(1200);
        const text = await page.evaluate(() => document.getElementById('root')!.innerText.replace(/\s+/g, ' ').trim());
        if (text.length < 80) failures.push(`${what}: ${name} is empty`);
        await shot(`${what}-${name}`);
      }
    };
    await round('3-online');

    // No network at all: the server is gone, and the page is opened again.
    online = false;
    await new Promise(r => {
      server.close(r);
      server.closeAllConnections();
    });
    await page.goto(base).catch((e: any) => failures.push(`offline: the page did not open (${String(e).slice(0, 80)})`));
    await up().catch(() => failures.push('offline: nothing was drawn'));
    await page.waitForTimeout(2500);
    await shot('4-offline');
    say('offline text:', (await page.evaluate(() => document.getElementById('root')!.innerText)).replace(/\s+/g, ' ').slice(0, 160));
    await round('5-offline');
    say('offline, tables that held the page:', (await tables()).waits.join(' ') || 'none');
  } catch (e) {
    failures.push(String(e).slice(0, 300));
  } finally {
    await browser.close();
    server.close();
  }
  for (const f of failures) say('✗', f);
  if (!failures.length) say('✓');
  return failures.length;
}

(async () => {
  let bad = 0;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  for (const e of engines.length ? engines : ['chromium']) bad += await check(e);
  process.exit(bad ? 1 : 0);
})();

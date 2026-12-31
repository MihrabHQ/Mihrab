#!/usr/bin/env node
/**
 * Every page on a small phone, at the usual text size, a large
 * one and a very large one, or in a computer's window, in English, German and Arabic: fails where text is cut, lies over
 * other text, or runs off the side.
 *
 *   npx rspack build --mode production --env web
 *   node scripts/large-text.ts [en|de|ar …] [--scale 1,1.3,2] [--only <part of a path>] [--shots <dir>]
 *   node scripts/large-text.ts [en|de|ar …] --wide
 *   node scripts/large-text.ts [en|de|ar …] --size 320x568,844x390,768x1024
 *
 * `--size` is the same look at any windows, at the usual text size.
 * `--wide` is the same look at the windows of a computer (WIDE), at the usual
 * text size, and that what a page is for is in the window (`THERE`): a graph or a list
 * scrolled to nothing has no word cut in it. The Log's graph was empty in
 * Arabic for as long as only the words were asked. With the system's scroll
 * bars, which a browser under test leaves out: desktop.yml runs it on Windows too.
 *
 * WHY THE WEB BUILD. The layout is the phones' own code (src/), and a browser
 * can be asked of every word whether it was cut; a phone cannot, without a
 * test app inside the app. A browser does not enlarge an app's text by itself,
 * so what an iPhone and Android do is done here to the page as it is made:
 * every font size and line height is multiplied (`insertRule`, where
 * react-native-web writes its styles), and the window says it was
 * (`fontScale`), which is what the pages ask when they choose a layout.
 *
 * WHAT IT DOES NOT SEE. `maxFontSizeMultiplier`, which a browser ignores: a
 * number held to a size on the phone is larger here. The phone's own fonts,
 * status bar and sheets. It is a net for whole pages, not the last word.
 *
 * A cut that is meant (a preview of a long text) is in `MEANT`, with its why.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import playwright from 'playwright-core';

const args = process.argv.slice(2);
const opt = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const LANGS = ['en', 'de', 'ar'].filter(l => !args.some(a => ['en', 'de', 'ar'].includes(a)) || args.includes(l));
/** What many have, and what the phones go up to (an iPhone higher still). */
const SCALES = (opt('--scale') ?? '1,1.3,2').split(',').map(Number);
const only = opt('--only');
const shots = opt('--shots');
const ROOT = path.join(import.meta.dirname, '..', 'build', 'web');
/** Points of an iPhone SE and of the narrowest Android phones still sold. */
const PHONE = { width: 360, height: 640 };
/** A computer's window: just wide enough for the tabs' names beside the pages, and a whole screen. */
const WIDE = [{ width: 1100, height: 700 }, { width: 1920, height: 1040 }];
const wide = args.includes('--wide');
const sizes = opt('--size')?.split(',').map(x => x.split('x').map(Number)).map(([width, height]) => ({ width: width!, height: height! }));
const LOOKS = sizes ? sizes.map(size => ({ size, scale: 1, as: `${size.width}×${size.height}` })) : wide ? WIDE.map(size => ({ size, scale: 1, as: `${size.width} wide` })) : SCALES.map(scale => ({ size: PHONE, scale, as: `×${scale}` }));

/** On a wide window, what has to be in it as the page opens: elements by test id. */
const THERE: { page: RegExp; what: string; atLeast: number }[] = [
  { page: /^\/log$/, what: '[data-testid^="20"]', atLeast: 20 },
  { page: /^\/quran$/, what: '[data-testid^="surah-"]', atLeast: 5 },
  { page: /^\/hadith$/, what: '[data-testid="hadith-beside"]', atLeast: 1 },
  { page: /^\/dhikr\/duas$/, what: '[data-testid="duas-beside"]', atLeast: 1 },
  { page: /^\/settings$/, what: '[data-testid^="settings-row-"]', atLeast: 5 },
  // The muṣḥaf has the whole window; every other page has the tabs beside it.
  { page: /^(?!\/read)/, what: '[data-testid^="side-"]', atLeast: 6 },
];

const PAGES = [
  '/', '/quran', '/hadith', '/dhikr/tasbih', '/dhikr/duas', '/dhikr/duas/morning', '/log', '/settings', '/month', '/month?share=1',
  '/read/1', '/hifz', '/tilawah', '/fasting', '/tajweed', '/help',
];

/**
 * The hours Today is looked at: its card says other things in the night, in
 * the afternoon and after Isha. Always these, and every other page at the
 * second, or a run is red or green by the hour it happens to begin.
 */
const HOURS = [3, 14, 21];
const at = (hour: number) => new Date(`${day(0)}T${String(hour).padStart(2, '0')}:00:00+01:00`);

/** Texts that may be cut: by the page and what the element or one around it is called or says. */
const MEANT: { page: RegExp; what: RegExp; why: string; /** Only at a text size past this. */ past?: number }[] = [
  { page: /^\/(?: at|$)/, what: /Isha ends|^ ?(Isha|Ischa) |Ischa endet|ينتهي وقت العشاء|العشاء \D*\d/, past: 1.3, why: 'the two names under the bar: a phone holds them at 1.3 (TABULAR_MAX_FONT_SCALE), a browser does not' },
  { page: /^\/(?: at|$)/, what: /Mihrab|محراب/, why: 'the heart opens into a line after a moment, measured while it is still folded' },
  { page: /share=1/, what: /./, why: 'the printed sheet, drawn to its own size and shown smaller' },
  { page: /^\/quran/, what: /^surah-\d/, why: 'a row of the surah list: one height for all, the whole of it in its label' },
  { page: /^\/month/, what: /Midnight|Third|Mitternacht|Drittel|منتصف|الثلث/, why: 'the columns past the edge: they follow the finger, and the edge fades to say so' },
  { page: /^\/(?: at|$)/, what: /khatmah|Khatma|reading|lesen|ختم|قراءة/i, why: 'the two half doors shrink their word to fit, which a browser does not do' },
  { page: /duas|tajweed|tilawah/, what: /^ ?(Morning|Morgen|الصباح|Reading the colours|Die Farben lesen|Al-Fatihah|الفاتحة)$/, why: 'the title shrinks to fit, which a browser does not do' },
  { page: /^\/log/, what: /\d{4}-\d\d-\d\d/, why: 'the month over the graph, wider than its column and drawn over the next' },
];

const TYPES: Record<string, string> = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', webp: 'image/webp', png: 'image/png', wasm: 'application/wasm', ttf: 'font/ttf' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  let file = path.join(ROOT, p === '/' ? 'index.html' : p);
  let status = 200;
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(ROOT, '404.html');
    status = 404;
  }
  res.writeHead(status, { 'content-type': TYPES[path.extname(file).slice(1)] ?? 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});

/** In the page, before anything of it runs: larger text, and a person who has been here before. */
function prepare({ scale, seed }: { scale: number; seed: Record<string, string> }) {
  if (!localStorage.getItem('large-text.seeded')) {
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
    localStorage.setItem('large-text.seeded', '1');
  }
  if (scale === 1) return;
  const times = (css: string) => css.replace(/(font-size|line-height):\s*([\d.]+)px/g, (_, prop, n) => `${prop}:${Number(n) * scale}px`);
  const insert = CSSStyleSheet.prototype.insertRule;
  CSSStyleSheet.prototype.insertRule = function (rule: string, at?: number) {
    return insert.call(this, times(rule), at);
  };
  // What is animated is written on the element, and not through a rule.
  const set = CSSStyleDeclaration.prototype.setProperty;
  CSSStyleDeclaration.prototype.setProperty = function (name: string, value: string | null, priority?: string) {
    const px = /^(font-size|line-height)$/.test(name) && /^([\d.]+)px$/.exec(value ?? '');
    return set.call(this, name, px ? `${Number(px[1]) * scale}px` : value, priority);
  };
}

type Fault = { kind: 'cut' | 'over' | 'off'; text: string; id: string };

/** In the page: what is wrong with it as it stands. */
function look(): Fault[] {
  const faults: Fault[] = [];
  const seen = (e: Element): boolean => {
    for (let n: Element | null = e; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) return false;
    }
    return true;
  };
  const idOf = (e: Element) => {
    const ids: string[] = [];
    for (let n: Element | null = e; n && ids.length < 3; n = n.parentElement) {
      const id = n.getAttribute('data-testid') ?? n.getAttribute('aria-label');
      if (id) ids.push(id.slice(0, 40));
    }
    return ids.join(' < ');
  };
  const scroller = (e: Element): Element | null => {
    for (let n = e.parentElement; n; n = n.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(n).overflowX + getComputedStyle(n).overflowY)) return n;
    }
    return null;
  };
  const sideways = (e: Element) => {
    for (let n = e.parentElement; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (/(auto|scroll)/.test(s.overflowX) && n.scrollWidth > n.clientWidth + 1) return true;
    }
    return false;
  };
  const words: { e: Element; r: DOMRect; within: Element | null; text: string }[] = [];
  for (const e of document.querySelectorAll('body [dir], body span, body div')) {
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent?.trim())) continue;
    // A word inside a sentence is the sentence's.
    if (e.parentElement && [...e.parentElement.childNodes].some(n => n.nodeType === 3 && n.textContent?.trim())) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || !seen(e)) continue;
    const text = (e.textContent ?? '').trim().replace(/\s+/g, ' ');
    const s = getComputedStyle(e);
    // The line's own height may be less than the letters': only a whole line gone is a cut.
    const line = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.2;
    const clipped = s.overflow !== 'visible' || s.overflowX !== 'visible';
    if (clipped && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + line * 0.6)) faults.push({ kind: 'cut', text: text.slice(0, 80), id: idOf(e) });
    const range = document.createRange();
    range.selectNodeContents(e);
    const ink = clipped ? r : range.getBoundingClientRect();
    if ((ink.right > innerWidth + 2 || ink.left < -2) && !sideways(e)) faults.push({ kind: 'off', text: text.slice(0, 80), id: idOf(e) });
    words.push({ e, r: ink, within: scroller(e), text });
  }
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j < words.length; j++) {
      const a = words[i]!;
      const b = words[j]!;
      // What floats over a page that scrolls is over its words by design.
      // So are the tabs at the foot, which the page goes on under.
      const tab = (e: Element) => e.closest('[data-testid^="tab-"]') != null;
      if (tab(a.e) !== tab(b.e)) continue;
      // A sheet lies over the page it was opened from.
      if (a.e.closest('[aria-modal="true"]') !== b.e.closest('[aria-modal="true"]')) continue;
      if (a.within !== b.within || a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      const small = Math.min(a.r.height, b.r.height);
      if (w > 4 && h > Math.max(4, small * 0.35)) {
        // One of the two not on top at its middle is a page or a sheet under this one.
        const top = (x: { e: Element; r: DOMRect }) => {
          const at = document.elementFromPoint(Math.min(innerWidth - 2, Math.max(1, (x.r.left + x.r.right) / 2)), Math.min(innerHeight - 2, Math.max(1, (x.r.top + x.r.bottom) / 2)));
          return at != null && (at === x.e || at.contains(x.e) || x.e.contains(at));
        };
        if (top(a) || top(b)) faults.push({ kind: 'over', text: `${a.text.slice(0, 40)} ✕ ${b.text.slice(0, 40)}`, id: `${idOf(a.e)} ✕ ${idOf(b.e)}` });
      }
    }
  }
  return faults;
}

/** In the page: how many of these are in the window, with a size, and not under something else. */
function inView(what: string): number {
  return [...document.querySelectorAll(what)].filter(e => {
    const r = e.getBoundingClientRect();
    const x = Math.min(r.right, innerWidth) + Math.max(r.left, 0);
    const y = Math.min(r.bottom, innerHeight) + Math.max(r.top, 0);
    if (r.width < 2 || r.height < 2 || r.right < 2 || r.left > innerWidth - 2 || r.bottom < 2 || r.top > innerHeight - 2) return false;
    const at = document.elementFromPoint(x / 2, y / 2);
    return at != null && (e.contains(at) || at.contains(e));
  }).length;
}

await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const base = `http://localhost:${port}`;
const browser = await playwright.chromium.launch(wide ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {});
let bad = 0;
function day(back: number) {
  const d = new Date();
  d.setDate(d.getDate() - back);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

for (const lang of LANGS) {
  // Its sizes beside each other: most of the time is waiting for a page to settle.
  await Promise.all(LOOKS.map(async ({ size, scale, as }) => {
    const context = await browser.newContext({ viewport: size, locale: lang === 'en' ? 'en-GB' : lang, timezoneId: 'Europe/Stockholm', isMobile: !wide, hasTouch: !wide, serviceWorkers: 'block' });
    // Nothing from outside: the pages are the app's own, and the same every night.
    await context.route(u => u.hostname !== 'localhost', r => r.abort());
    if (scale !== 1) {
      await context.route(/\.js$/, async r => {
        const answer = await r.fetch();
        await r.fulfill({ response: answer, body: (await answer.text()).replace(/fontScale:1,/g, `fontScale:${scale},`) });
      });
    }
    const statuses = ['on-time', 'late', 'on-time', 'missed', 'qadha'];
    const seed = {
      // Mihrab Web's own one-time card (WebBookmarkOffer) would lie over Today, and hold it from being scrolled.
      'mihrab.webBookmarkOffer.v1': '1',
      'prayerapp.settings.v1': JSON.stringify({ onboardingComplete: true, locationOnboardingComplete: true, languagePicked: true, language: lang, locationMode: 'manual', manualLatitude: 59.3293, manualLongitude: 18.0686, manualLocationLabel: 'Stockholm' }),
      'prayerapp.journal.v1': JSON.stringify(Array.from({ length: 40 }, (_, i) => ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map((prayer, n) => ({ date: day(i + 1), prayer, status: statuses[(i * 3 + n) % 5], loggedAt: new Date().toISOString() }))).flat()),
      'mihrab.quran.v1': JSON.stringify({ lastRead: { surah: 15, ayah: 2, page: 262, mode: 'mushaf', updatedAt: Date.now() }, khatmah: [{ id: 'k1', startedAt: Date.now() - 20 * 864e5, targetDays: 30, pagesRead: 142, completedAt: null }] }),
    };
    await context.addInitScript(prepare, { scale, seed });
    await context.clock.install({ time: at(14) });
    const page = await context.newPage();
    const said = new Set<string>();
    const check = async (name: string) => {
      for (const down of [0, 1, 2]) {
        if (down) {
          await page.mouse.move(size.width / 2, 400);
          await page.mouse.wheel(0, 520);
        }
        await page.waitForTimeout(down ? 350 : 0);
        const now = async () => (await page.evaluate(look)).filter(f => !MEANT.some(m => scale > (m.past ?? 0) && m.page.test(name) && m.what.test(`${f.id} ${f.text}`)));
        let faults = await now();
        // A page still finding its place, on a machine with much to do, is no fault: what is wrong is wrong a moment later too.
        if (faults.length) {
          await page.waitForTimeout(1500);
          // (By its words without their numbers: the time left counts on.)
          const key = (f: Fault) => `${f.kind} ${f.text.replace(/\p{Nd}+/gu, '0')}`;
          const still = new Set((await now()).map(key));
          faults = faults.filter(f => still.has(key(f)));
        }
        for (const f of faults) {
          const line = `${lang} ${as} ${name}: ${{ cut: 'cut', over: 'over one another', off: 'off the side' }[f.kind]}: “${f.text}”${f.id ? ` (${f.id})` : ''}`;
          if (said.has(line)) continue;
          said.add(line);
          bad++;
          console.log(line);
        }
        if (shots) await page.screenshot({ path: path.join(shots, `${lang}-${sizes ? as.replace('×', 'x') : wide ? size.width : scale}-${name.replace(/\W+/g, '_')}-${down}.png`) });
      }
    };
    const open = async (p: string) => {
      await page.goto(base + p);
      await page.waitForFunction(() => (document.getElementById('root')?.innerText.trim().length ?? 0) > 20 && !document.getElementById('loading'), null, { timeout: 60_000 });
      await page.waitForTimeout(1500);
    };
    const looks = PAGES.filter(x => !only || x.includes(only)).flatMap(p => (p === '/' ? HOURS : [14]).map(hour => ({ p, hour })));
    for (const { p, hour } of looks) {
      try {
        await context.clock.setSystemTime(at(hour));
        await open(p);
        for (const t of wide ? THERE.filter(x => x.page.test(p)) : []) {
          const n = await page.evaluate(inView, t.what);
          if (n >= t.atLeast) continue;
          bad++;
          console.log(`${lang} ${as} ${p}: ${n} of ${t.what} in the window, ${t.atLeast} wanted`);
        }
        await check(p === '/' ? `/ at ${hour}` : p);
      } catch (e) {
        bad++;
        console.log(`${lang} ${as} ${p}: did not open: ${String(e).slice(0, 160)}`);
      }
    }
    // Nor have the duas one at a time, what they are read by, and their end: each is pressed for.
    if (!only || 'duas'.includes(only)) {
      const id = (x: string) => page.locator(`[data-testid="${x}"]`).last();
      const press = async (x: string, wait = 600) => {
        await id(x).click({ timeout: 5000 });
        await page.waitForTimeout(wait);
      };
      try {
        await open('/dhikr/duas/morning');
        await press('duas-options', 900);
        await press('duas-one-toggle');
        await check('duas › how to read');
        await press('duas-change-order', 900);
        await check('duas › the order');
        // The first, and one that is counted.
        await page.getByText({ en: 'Done', de: 'Fertig', ar: 'تم' }[lang]!, { exact: true }).last().click({ timeout: 5000 });
        await page.waitForTimeout(900);
        await check('duas › one at a time');
        for (let i = 0; i < 4; i++) await press('duas-forward', 200);
        await press('duas-main');
        await check('duas › one that is counted');
        // To the last, and past it once the page has stood a moment.
        for (let i = 0; i < 20 && (await id('duas-finished').count()) === 0; i++) await press('duas-forward', 700);
        if ((await id('duas-finished').count()) === 0) throw new Error('its end was not reached');
        await check('duas › read to the end');
      } catch (e) {
        bad++;
        console.log(`${lang} ${as} duas, one at a time: ${String(e).slice(0, 200)}`);
      }
    }
    // Settings' own pages have no address: each row is pressed.
    if (!only || 'settings'.includes(only)) {
      await open('/settings');
      // The rows of the index: a button with a name, as wide as the page.
      const names = await page.evaluate(() =>
        [...document.querySelectorAll('#root [role="button"][aria-label]')].filter(e => e.matches('[data-testid^="settings-row-"]') || e.getBoundingClientRect().width > innerWidth * 0.7).map(e => e.getAttribute('aria-label') ?? ''),
      );
      for (const id of names) {
        await open('/settings');
        await page.locator(`#root [role="button"][aria-label="${id}"]`).last().click({ timeout: 5000 }).catch(() => undefined);
        await page.waitForTimeout(1200);
        await check(`settings › ${id}`);
      }
      if (names.length === 0) {
        bad++;
        console.log(`${lang} ${as} settings: no rows found`);
      }
    }
    console.log(`${lang} ${as}: looked`);
    await context.close();
  }));
}
await browser.close();
server.close();
console.log(bad ? `${bad} faults` : 'nothing cut, nothing over anything else');
process.exitCode = bad ? 1 : 0;

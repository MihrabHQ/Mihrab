#!/usr/bin/env node
/**
 * A card made in real browsers: the file that comes out is the card, at its
 * full size, with its photograph and its text in it.
 *
 *   npm run bundle && npx rspack build --mode production --env web
 *   node scripts/web-card.ts [chromium|firefox|webkit …] [--phone] [--shots <dir>]
 *
 * A browser draws the card anew to make a picture of it (web/webapp/
 * drawMarkup.js), and each engine has its own way of leaving something out:
 * the photograph, the faces, the enlargement. So the picture is measured
 * against the preview beside it: the same bands of light and dark.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import playwright from 'playwright-core';

const args = process.argv.slice(2);
const engines = args.filter(a => ['chromium', 'firefox', 'webkit'].includes(a));
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
const phone = args.includes('--phone');
const ROOT = path.join(import.meta.dirname, '..', 'build', 'web');
const BUNDLE = path.join(import.meta.dirname, '..', 'build', 'bundle');
const texts: Record<string, number> = {};
for (const f of fs.readdirSync(path.join(BUNDLE, 'quran'), { recursive: true, encoding: 'utf8' })) {
  const at = path.join(BUNDLE, 'quran', f);
  if (fs.statSync(at).isFile()) texts[`bundle/quran/${f.split(path.sep).join('/')}`] = fs.statSync(at).size;
}
const TYPES: Record<string, string> = { html: 'text/html', js: 'text/javascript', json: 'application/json', webp: 'image/webp', png: 'image/png', wasm: 'application/wasm', ttf: 'font/ttf' };

const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url!, 'http://x').pathname);
  if (p === '/files/index.json') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(texts));
    return;
  }
  // The Qur'an's text, as the built site has it (build-web.ts).
  let f = p.startsWith('/files/bundle/') ? path.join(BUNDLE, p.slice(14)) : path.join(ROOT, p === '/' ? 'index.html' : p);
  let status = 200;
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    f = path.join(ROOT, '404.html');
    status = 404;
  }
  res.writeHead(status, { 'content-type': TYPES[path.extname(f).slice(1)] ?? 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

/** The brightness of a picture on a grid, 0–255, drawn by the browser itself. */
const grid = (page: any, png: Buffer) =>
  page.evaluate(async (b64: string) => {
    const image = new Image();
    image.src = `data:image/png;base64,${b64}`;
    await image.decode();
    // Averaged by hand: engines shrink a picture each in their own way.
    const [W, H, N] = [18, 32, 20];
    const c = document.createElement('canvas');
    c.width = W * N;
    c.height = H * N;
    const x = c.getContext('2d')!;
    x.drawImage(image, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const out: number[] = new Array(W * H).fill(0);
    for (let i = 0; i < d.length; i += 4) {
      const px = i / 4;
      out[Math.floor(Math.floor(px / c.width) / N) * W + Math.floor((px % c.width) / N)]! += (d[i]! + d[i + 1]! + d[i + 2]!) / 3 / (N * N);
    }
    return { w: image.naturalWidth, h: image.naturalHeight, cells: out };
  }, png.toString('base64'));

async function check(engine: string): Promise<string[]> {
  const failures: string[] = [];
  const base = `http://localhost:${(server.address() as { port: number }).port}`;
  const browser = await (playwright as any)[engine].launch();
  const ctx = await browser.newContext({
    viewport: phone ? { width: 390, height: 844 } : { width: 1300, height: 900 },
    deviceScaleFactor: phone ? 3 : 1,
    locale: 'en-US',
    acceptDownloads: true,
  });
  const page = await ctx.newPage();
  // A times service that turned this machine away (CI's share an address) is
  // no fault of the page's: as in web-check.ts.
  page.on('pageerror', (e: unknown) => {
    if (!/cannot load https?:\s?\/+(api\.aladhan\.com|ipwho\.is)\//.test(String(e))) failures.push(`error in the page: ${String(e).slice(0, 200)}`);
  });
  try {
    await page.goto(`${base}/card/49-12`);
    // A first visit is asked a few things first; the card's address is opened after.
    const next = page.getByText(/^(Yes, that.s right|Continue|Next|Skip|Not now|Get started|Done|Maybe later|Start|Got it)$/);
    for (let i = 0, quiet = 0; i < 40 && quiet < 6; i++) {
      await page.waitForTimeout(500);
      const there = await next.count();
      quiet = there || i < 8 ? 0 : quiet + 1;
      if (there) await next.last().click({ timeout: 2000 }).catch(() => undefined);
    }
    await page.goto(`${base}/card/49-12`);
    const share = page.getByText('Share', { exact: true }).last();
    await share.waitFor({ timeout: 60_000 });
    await page.getByText('9:16', { exact: true }).click();
    await page.waitForTimeout(4000);
    const words = await page.evaluate(() => document.getElementById('root')!.innerText);
    if (!words.includes('avoid much')) failures.push('the card has no translation');
    if (!/ٱجْتَنِبُوا/.test(words)) failures.push('the card has no ayah');
    if (shots) await page.screenshot({ path: path.join(shots, `card-${engine}${phone ? '-phone' : ''}-page.png`) });
    const down = page.waitForEvent('download', { timeout: 60_000 });
    await share.click();
    const file = await down;
    const name = file.suggestedFilename();
    if (name !== 'mihrab-49-12-1.png') failures.push(`the file is called ${name}`);
    const png = fs.readFileSync(await file.path());
    if (shots) fs.writeFileSync(path.join(shots, `card-${engine}${phone ? '-phone' : ''}.png`), png);
    const made = await grid(page, png);
    if (made.w !== 1080 || made.h !== 1920) failures.push(`the picture is ${made.w} × ${made.h}, not 1080 × 1920`);
    const box = await page.evaluate(() => {
      // The preview: the largest box in the card's proportions.
      let best: DOMRect | null = null;
      for (const el of document.querySelectorAll('div')) {
        const r = el.getBoundingClientRect();
        if (r.width > 100 && Math.abs(r.width / r.height - 9 / 16) < 0.01 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && (!best || r.width > best.width)) best = r;
      }
      return best && { x: best.x, y: best.y, width: best.width, height: best.height };
    });
    if (!box) failures.push('no preview to hold it against');
    else {
      const seen = await grid(page, await page.screenshot({ clip: box }));
      const off = made.cells.reduce((n: number, v: number, i: number) => n + Math.abs(v - seen.cells[i]), 0) / made.cells.length;
      console.log(`[${engine}] ${name}, ${(png.length / 1e6).toFixed(1)} MB, ${off.toFixed(1)} off the preview`);
      if (off > 8) failures.push(`the picture is not the preview: ${off.toFixed(1)} of 255 apart`);
    }
    // The month's sheet, on the way it is shared most: a picture, and A4.
    await page.goto(`${base}/month?share=1`);
    for (const [button, want] of [['Share image', /^mihrab-\d{4}-\d\d\.png$/], ['Share PDF (A4)', /^mihrab-\d{4}-\d\d\.pdf$/]] as const) {
      const b = page.getByText(button, { exact: true }).last();
      await b.waitFor({ timeout: 60_000 });
      await page.waitForTimeout(3000);
      const [sheet] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), b.click()]);
      const bytes = fs.readFileSync(await sheet.path());
      console.log(`[${engine}] ${sheet.suggestedFilename()}, ${(bytes.length / 1e6).toFixed(1)} MB`);
      if (!want.test(sheet.suggestedFilename())) failures.push(`the sheet is called ${sheet.suggestedFilename()}`);
      if (bytes.length < 50_000) failures.push(`${sheet.suggestedFilename()} has nothing in it`);
      if (shots) fs.writeFileSync(path.join(shots, `month-${engine}${path.extname(sheet.suggestedFilename())}`), bytes);
    }
  } catch (e) {
    failures.push(String(e).slice(0, 400));
    if (shots) await page.screenshot({ path: path.join(shots, `card-${engine}-failed.png`) }).catch(() => undefined);
  }
  await browser.close();
  return failures;
}

await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
let bad = 0;
for (const e of engines.length ? engines : ['chromium', 'firefox', 'webkit']) {
  const failures = await check(e);
  for (const f of failures) console.log(`[${e}] ✗ ${f}`);
  if (!failures.length) console.log(`[${e}] ✓`);
  bad += failures.length;
}
server.close();
process.exit(bad ? 1 : 0);

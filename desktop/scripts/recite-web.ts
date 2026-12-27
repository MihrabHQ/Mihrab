#!/usr/bin/env node
/**
 * Listening (Recite) in a real browser, end to end: the browser engine
 * (web/shims/recite.js) under the app's own session and follower, with a
 * recitation played into Chromium's fake microphone.
 *
 *   node scripts/recite-web.ts --model <dir> --audio <file.wav> [--surah 67] [--ayahs 5] [--seconds 90] [--min 0.9]
 *
 * --model  a folder holding model.int8.onnx (the `data-recite-v1` release)
 * --audio  a WAV of the recitation of the surah's first <ayahs> āyahs, at any
 *          sample rate (48 kHz exercises the resampler); Chromium loops it
 *
 * Builds scripts/recite-web/page.ts with the web app's own webpack config
 * (its page and content security policy included), serves it on localhost,
 * and fails unless at least <min> of the words are heard. Prints how long
 * the model took to load, the benchmark the capability is decided by, the
 * longest the page's thread was ever blocked, and when each word was heard.
 */
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import rspackCore from '@rspack/core';
import playwrightCore from 'playwright-core';
const require = createRequire(import.meta.url);
const { rspack } = rspackCore;
const { chromium } = playwrightCore;

const args = process.argv.slice(2);
const arg: any = (name: string, dflt: string | number) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const MODEL = path.resolve(arg('model', ''));
const AUDIO = path.resolve(arg('audio', ''));
const SURAH = Number(arg('surah', 67));
const AYAHS = Number(arg('ayahs', 5));
const SECONDS = Number(arg('seconds', 90));
const MIN = Number(arg('min', 0.9));
const DESKTOP = path.resolve(import.meta.dirname, '..');
const SURAHS = path.join(DESKTOP, '..', 'assets', 'quran', 'surahs');

function build(outDir: string) {
  const config = require(path.join(DESKTOP, 'rspack.config.js'))({ web: true }, { mode: 'production' });
  config.entry = path.join(import.meta.dirname, 'recite-web', 'page.ts');
  config.output = { ...config.output, path: outDir, publicPath: '/' };
  // The page's own HTML (and its CSP), not the 404 copy.
  let seenHtml = false;
  config.plugins = config.plugins.filter((p: { constructor: { name: string; }; }) => {
    if (p.constructor.name !== 'HtmlWebpackPlugin') return true;
    if (seenHtml) return false;
    seenHtml = true;
    return true;
  });
  return new Promise<void>((resolve, reject) =>
    rspack(config, (err, stats: any) => {
      if (err) return reject(err);
      if (stats.hasErrors()) return reject(new Error(stats.toString({ all: false, errors: true })));
      resolve();
    }),
  );
}

const TYPES: any = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json' };
function serve(outDir: string) {
  const server = http.createServer((req: any, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file;
    if (url.startsWith('/model/')) file = path.join(MODEL, path.basename(url));
    else if (url.startsWith('/surah/')) file = path.join(SURAHS, path.basename(url));
    else file = path.join(outDir, url === '/' ? 'index.html' : url.slice(1));
    if (!file.startsWith(MODEL) && !file.startsWith(SURAHS) && !file.startsWith(outDir)) {
      res.writeHead(403).end();
      return;
    }
    fs.readFile(file, (e, body) => {
      if (e) return void res.writeHead(404).end();
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function main() {
  if (!fs.existsSync(path.join(MODEL, 'model.int8.onnx'))) throw new Error('--model: no model.int8.onnx there');
  if (!fs.existsSync(AUDIO)) throw new Error('--audio: no such file');
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recite-web-'));
  console.log('building the test page…');
  await build(outDir);
  const server: any = await serve(outDir);
  const port = server.address().port;
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-audio-capture=${AUDIO}`,
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  try {
    const context = await browser.newContext({ permissions: ['microphone'] });
    const page: any = await context.newPage();
    page.on('pageerror', (e: any) => console.log(`[page:uncaught] ${e.message}`));
    page.on('console', (m: any) => {
      if (m.type() === 'error' || m.type() === 'warning') console.log(`[page:${m.type()}] ${m.text().slice(0, 300)}`);
    });
    const parity = arg('parity', '');
    await page.goto(`http://127.0.0.1:${port}/?surah=${SURAH}&ayahs=${AYAHS}&model=/model${parity ? `&parity=${parity}` : ''}`);
    const t0 = Date.now();
    let r = null;
    while (Date.now() - t0 < SECONDS * 1000) {
      await page.waitForTimeout(2000);
      r = await page.evaluate(() => (window as any).__recite);
      if (r?.error || r?.done || (r?.total && r.heard >= r.total)) break;
    }
    if (parity) {
      console.log(JSON.stringify(r?.parity ?? r, null, 1));
      if (!r?.parity) throw new Error(`failed: ${r?.error ?? 'no result'}`);
      return;
    }
    const { heardAt, ...summary } = r ?? {};
    console.log(JSON.stringify(summary, null, 1));
    console.log('heard at (word, s):', JSON.stringify(heardAt));
    if (!r || r.error) throw new Error(`failed: ${r?.error ?? 'no result'}`);
    const share = r.total ? r.heard / r.total : 0;
    console.log(`${r.heard} of ${r.total} words heard (${(share * 100).toFixed(1)} %)`);
    if (share < MIN) throw new Error(`fewer than ${MIN * 100} % of the words were heard`);
    console.log('RECITE WEB OK');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch(e => {
  console.error(e.message);
  process.exit(1);
});

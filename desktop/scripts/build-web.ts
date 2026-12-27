#!/usr/bin/env node
/**
 * Assemble Mihrab Web: the app built for a browser, and beside it,
 * everything the Qur'an reader would otherwise download — so the web app has
 * no download manager and nothing to wait for.
 *
 *   npx rspack build --mode production --env web        # → build/web
 *   node scripts/build-web.ts --profile <dir> --out <dir>
 *
 * --profile  a desktop app profile (its userData folder) that has the
 *            muṣḥaf, both tajwīd sets, the four riwāyāt and Husary's word
 *            timings downloaded by the app itself — so every file is in
 *            exactly the form the app writes it. Recitation audio in it is
 *            left out: the web app plays from the reciter's own server.
 * --out      the web app site's folder (the MihrabHQ.github.io repository).
 *
 * The hard-word meanings are fetched here, from the app's own mirror, and
 * written as the app writes them (src/quran/wordMeanings.ts).
 *
 * So are the Hadith packs (src/hadith/packs.ts): every pack the app would
 * download, in the app's thirteen languages — HadeethEnc and its topic tree
 * in each, an-Nawawi's Arabic, and the seven books — from the
 * `data-hadith-v1` release, each checked against the SHA-256 its manifest
 * gives and put where the app keeps them (Documents/hadith/v1/<key>.json).
 * The Hadith tab then finds them there and offers no download. So is the
 * recitation model (src/quran/recite/reciteSource.ts), from `data-recite-v1`
 * by its pins, with the marker a passed download leaves: listening (Recite)
 * starts without a download. A pack the
 * profile already holds as the manifest names it is copied instead of
 * fetched: the site's own files/ is that profile when the site is rebuilt,
 * so an unchanged pack is not downloaded again. The Library's books are
 * not carried: Mihrab Web has no Library.
 *
 * `files/index.json` lists every preloaded file with its size: the web app's
 * file layer (web/webapp/bridge.js) answers exists/stat/ls from it.
 */
import { createRequire } from 'module';
import fs from 'fs';
const fsp = fs.promises;
import path from 'path';
const require = createRequire(import.meta.url);

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : null;
};
const profile = arg('profile') ?? '';
const out = arg('out') ?? '';

const DESKTOP = path.resolve(import.meta.dirname, '..');
const BUILD = path.join(DESKTOP, 'build', 'web');
const BUNDLE = path.join(DESKTOP, 'build', 'bundle');
const DOCS = path.join(profile, 'Documents');
const FILES = path.join(out, 'files');
const MIRROR = 'https://github.com/MihrabHQ/Mihrab/releases/download/data-wordmeanings-v1';
const HADITH_MIRROR = 'https://github.com/MihrabHQ/Mihrab/releases/download/data-hadith-v1';
/** The app's languages: the locale files, which are kept to these thirteen (AGENTS.md). */
const APP_LANGS = fs
  .readdirSync(path.join(DESKTOP, '..', 'src', 'i18n', 'locales'))
  .filter(n => n.endsWith('.json'))
  .map(n => n.slice(0, -5))
  .sort();
// A fixed stamp, so rebuilding the site does not rewrite 114 unchanged files.
const WORD_MEANINGS_STAMP = '2026-01-01T00:00:00.000Z';

/** What the profile must hold, and how many files at least. */
const PRELOADED: any = [
  ['quran/fonts/v2', 605], // 604 pages + the release stamp
  ['quran/fonts/v4-tajweed', 1208], // light and dark
  ['quran/riwayat/v1/indopak', 5],
  ['quran/riwayat/v1/warsh', 3],
  ['quran/riwayat/v1/qalun', 3],
  ['quran/riwayat/v1/shubah', 3],
];
const TIMINGS = 'quran/timings/husary.json';

async function copyDir(from: string | URL, to: any) {
  await fsp.mkdir(to, { recursive: true });
  await fsp.cp(from, to, { recursive: true, filter: src => !/\.(part|dl)$/.test(src) });
}

async function count(dir: fs.PathLike) {
  return (await fsp.readdir(dir)).filter(n => !n.startsWith('.')).length;
}

async function wordMeanings(dest: any) {
  await fsp.mkdir(dest, { recursive: true });
  const surahs = path.join(DESKTOP, '..', 'assets', 'quran', 'surahs');
  let next = 1;
  const worker = async () => {
    for (;;) {
      const surah = next++;
      if (surah > 114) return;
      const expected = JSON.parse(await fsp.readFile(path.join(surahs, `${String(surah).padStart(3, '0')}.json`), 'utf8')).arabic.length;
      let body = null;
      for (let attempt = 1; attempt <= 3 && !body; attempt++) {
        try {
          const res = await fetch(`${MIRROR}/${surah}.json`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          body = await res.json();
        } catch (e: any) {
          if (attempt === 3) throw new Error(`word meanings ${surah}: ${e.message}`);
        }
      }
      const rows = body?.result;
      // As the app insists: the surah's whole ayah list, or nothing.
      if (!Array.isArray(rows) || rows.length < expected) throw new Error(`word meanings ${surah}: ${rows?.length} of ${expected} ayahs`);
      const glosses: any = {};
      for (const r of rows) {
        const text = String(r.translation ?? '').trim();
        if (text) glosses[String(r.aya)] = text;
      }
      await fsp.writeFile(path.join(dest, `${surah}.json`), JSON.stringify({ v: 1, fetchedAt: WORD_MEANINGS_STAMP, glosses }));
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

/**
 * The packs Mihrab Web carries, by the release's manifest: each key with the
 * entry that names it. Exported for the test that holds it to the app's own
 * keys (src/hadith/catalog.ts).
 */
function hadithPacks(m: { books: any; nawawi: any; categories: { [x: string]: any; }; henc: { all: { langs: { [x: string]: any; }; }; }; }, langs = APP_LANGS) {
  const out = [];
  for (const [book, e] of Object.entries<any>(m.books ?? {})) out.push([`books/${book}`, e]);
  if (m.nawawi) out.push(['nawawi/ar', m.nawawi]);
  for (const l of langs) {
    if (m.categories?.[l]) out.push([`categories/${l}`, m.categories[l]]);
    if (m.henc?.all?.langs?.[l]) out.push([`henc/all/${l}`, m.henc.all.langs[l]]);
  }
  return out;
}

const sha256: any = (buf: NonSharedBuffer) => require('crypto').createHash('sha256').update(buf).digest('hex');

async function fetchBytes(url: string | Request, what: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e: any) {
      if (attempt === 4) throw new Error(`${what}: ${e.message}`);
      // GitHub's release storage answers a 502 now and then; a moment later it serves the file.
      await new Promise(r => setTimeout(r, 2000 * attempt));
    }
  }
}

/** Every pack into `dest` (the site's Documents), reused from the profile where it is the same file. */
async function hadith(dest: string) {
  const m = JSON.parse((await fetchBytes(`${HADITH_MIRROR}/manifest.json`, 'hadith manifest')).toString('utf8'));
  const packs = hadithPacks(m);
  // Every language must be there: a missing one would be a Hadith tab that asks to download.
  for (const l of APP_LANGS) {
    if (!packs.some(([k]) => k === `henc/all/${l}`)) throw new Error(`the hadith release has no HadeethEnc pack in ${l}`);
    if (!packs.some(([k]) => k === `categories/${l}`)) throw new Error(`the hadith release has no topic tree in ${l}`);
  }
  let next = 0;
  let reused = 0;
  let bytes = 0;
  const worker = async () => {
    for (;;) {
      const item = packs[next++];
      if (!item) return;
      const [key, entry] = item;
      if (!entry.sha256) throw new Error(`hadith ${key}: the manifest gives no SHA-256`);
      const rel = path.join('hadith', 'v1', `${key}.json`);
      const target = path.join(dest, rel);
      await fsp.mkdir(path.dirname(target), { recursive: true });
      const have = path.join(DOCS, rel);
      let body = fs.existsSync(have) ? await fsp.readFile(have) : null;
      if (body && sha256(body) === entry.sha256) reused++;
      else {
        // As the app names the asset (src/config/mirrors.ts, hadithAssetName).
        body = await fetchBytes(`${HADITH_MIRROR}/${key.split('/').join('.')}.json`, `hadith ${key}`);
        if (sha256(body) !== entry.sha256) throw new Error(`hadith ${key}: not the file the manifest names`);
      }
      await fsp.writeFile(target, body);
      bytes += body.length;
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { count: packs.length, reused, bytes };
}

/**
 * The recitation model (Recite), as the app pins it: the files, sizes and
 * SHA-256s of src/quran/recite/reciteSource.ts and the tag of
 * src/config/mirrors.ts, read from the source so they cannot drift.
 * Exported for the test that holds it to the app's own RECITE_FILES.
 */
function recitePins() {
  const src = fs.readFileSync(path.join(DESKTOP, '..', 'src', 'quran', 'recite', 'reciteSource.ts'), 'utf8');
  const mirrors = fs.readFileSync(path.join(DESKTOP, '..', 'src', 'config', 'mirrors.ts'), 'utf8');
  const version = Number(/RECITE_MODEL_VERSION = (\d+)/.exec(src)?.[1]);
  const tag = /\brecite: '([^']+)'/.exec(mirrors)?.[1];
  const files = [...src.matchAll(/name: '([^']+)',\s*bytes: (\d+),\s*sha256: '([0-9a-f]{64})'/g)].map(m => ({
    name: m[1],
    bytes: Number(m[2]),
    sha256: m[3],
  }));
  if (!version || !tag || !files.some(f => f.name === 'model.int8.onnx')) throw new Error('could not read the recitation model pins');
  return { version, tag, files };
}

/**
 * Every pinned file into `dest` (the site's Documents) where the app keeps
 * them, quran/recite/v<version>/, and the marker the app writes after a
 * download that passed its pins — so Mihrab Web finds the model already
 * there and never offers to download it. Reused from the profile when it is
 * the same file, as the Hadith packs are.
 */
async function reciteModel(dest: string) {
  const { version, tag, files } = recitePins();
  const rel = path.join('quran', 'recite', `v${version}`);
  await fsp.mkdir(path.join(dest, rel), { recursive: true });
  let reused = 0;
  for (const f of files) {
    const have = path.join(DOCS, rel, f.name);
    let body = fs.existsSync(have) ? await fsp.readFile(have) : null;
    if (body && body.length === f.bytes && sha256(body) === f.sha256) reused++;
    else {
      body = await fetchBytes(`https://github.com/MihrabHQ/Mihrab/releases/download/${tag}/${f.name}`, `recite ${f.name}`);
      if (body.length !== f.bytes || sha256(body) !== f.sha256) throw new Error(`recite ${f.name}: not the file the app pins`);
    }
    await fsp.writeFile(path.join(dest, rel, f.name), body);
  }
  const model: any = files.find(f => f.name === 'model.int8.onnx');
  await fsp.writeFile(path.join(dest, rel, 'verified.json'), JSON.stringify({ sha256: model.sha256 }));
  return { count: files.length, reused, bytes: files.reduce((n, f) => n + f.bytes, 0) };
}

async function manifest(root: string) {
  const index: any = {};
  const walk = async (rel: string) => {
    for (const e of await fsp.readdir(path.join(root, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.name.startsWith('.') || r === 'index.json') continue;
      if (e.isDirectory()) await walk(r);
      else index[r] = (await fsp.stat(path.join(root, r))).size;
    }
  };
  await walk('');
  return index;
}

// For the tests, and for trying the Hadith packs without a muṣḥaf profile.
export { hadithPacks, hadith, manifest, recitePins, reciteModel, APP_LANGS };

async function main() {
  if (!fs.existsSync(path.join(BUILD, 'index.html'))) throw new Error('no build/web: run `npx rspack build --mode production --env web` first');
  for (const [rel, min] of PRELOADED) {
    const dir = path.join(DOCS, rel);
    if (!fs.existsSync(dir) || (await count(dir)) < min) throw new Error(`the profile is missing ${rel} (want ${min} files)`);
  }
  if (!fs.existsSync(path.join(DOCS, TIMINGS))) throw new Error(`the profile is missing ${TIMINGS}`);

  // The app, replacing the last one but keeping the repository's own files.
  await fsp.mkdir(out, { recursive: true });
  for (const name of await fsp.readdir(out)) {
    if (['.git', '.github', 'README.md', 'LICENSE', 'CNAME'].includes(name)) continue;
    await fsp.rm(path.join(out, name), { recursive: true, force: true });
  }
  await fsp.cp(BUILD, out, { recursive: true });
  await fsp.writeFile(path.join(out, '.nojekyll'), '');
  // Governs the whole mihrabhq.github.io host (Mihrab Web, the Linux repo and the mihrab-methods docs).
  await fsp.writeFile(
    path.join(out, 'robots.txt'),
    'User-agent: *\nAllow: /\n\nSitemap: https://mihrabhq.github.io/mihrab-methods/sitemap.xml\n',
  );
  // What a browser needs to put Mihrab on a home screen or install it.
  for (const name of ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) {
    await fsp.copyFile(path.join(DESKTOP, 'web', 'webapp', name), path.join(out, name));
  }

  // The preloaded tree, laid out as the app's own folders are.
  console.log('copying the muṣḥaf, tajwīd and riwāyāt…');
  for (const [rel] of PRELOADED) await copyDir(path.join(DOCS, rel), path.join(FILES, 'Documents', rel));
  await fsp.mkdir(path.dirname(path.join(FILES, 'Documents', TIMINGS)), { recursive: true });
  await fsp.copyFile(path.join(DOCS, TIMINGS), path.join(FILES, 'Documents', TIMINGS));
  await copyDir(BUNDLE, path.join(FILES, 'bundle'));
  console.log('fetching the hard-word meanings…');
  await wordMeanings(path.join(FILES, 'Documents', 'quran', 'wordmeanings'));
  console.log('the Hadith packs…');
  const h = await hadith(path.join(FILES, 'Documents'));
  console.log(`  ${h.count} packs, ${(h.bytes / 1e6).toFixed(0)} MB (${h.reused} unchanged, ${h.count - h.reused} fetched)`);
  console.log('the recitation model…');
  const r = await reciteModel(path.join(FILES, 'Documents'));
  console.log(`  ${r.count} files, ${(r.bytes / 1e6).toFixed(0)} MB (${r.reused} unchanged, ${r.count - r.reused} fetched)`);

  const index = await manifest(FILES);
  await fsp.writeFile(path.join(FILES, 'index.json'), JSON.stringify(index));
  const bytes: any = Object.values<any>(index).reduce((a, b) => a + b, 0);
  console.log(`Mihrab Web: ${Object.keys(index).length} preloaded files, ${(bytes / 1e6).toFixed(0)} MB → ${out}`);
}

if (process.argv[1] === import.meta.filename) {
  if (!profile || !out) {
    console.error('usage: build-web.ts --profile <app profile> --out <site folder>');
    process.exit(1);
  }
  main().catch(e => {
    console.error(e.message);
    process.exit(1);
  });
}

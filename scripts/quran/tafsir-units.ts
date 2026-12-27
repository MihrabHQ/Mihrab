#!/usr/bin/env node
/**
 * Which ayat each tafsir explains together (docs/daily-cards-plan.md §1.1).
 *
 *   node scripts/quran/tafsir-units.ts     # writes scripts/quran/tafsir-units.json
 *
 * Some editions write one commentary for a group of ayat, and the corpus
 * stores that same text under every ayah of the group (Ibn Kathir has one
 * text for al-ʿAṣr 1–3). So a run of identical consecutive texts is a group,
 * and that is all this reads: it never judges a commentary's words.
 *
 * ONE ARTEFACT IS NOT A GROUP. Muyassar's first ayah or two carry the
 * surah's naming note ("تسمية السورة …") in front of the commentary, and
 * the corpus repeats that note where the ayah has no text of its own — so
 * 103:1–2 look grouped when Muyassar explains them apart. A run whose text
 * opens with the naming note is reported as `naming`, not as a group, and
 * the review shows it.
 *
 * Only the surahs the draft or the picks name are read: the units matter
 * only there. The files come from the app's own mirror (GitHub releases
 * `data-tafsir-<edition>`, src/config/mirrors.ts), cached in
 * scripts/quran/.cache/ (ignored by git).
 *
 * Output, per anchor "s:a", per edition, only where it differs from [a, a]:
 *   [from, to]                          a group
 *   { naming: [from, to] }              the naming-note artefact
 *   { missing: true }                   the edition has no text for this ayah
 */
import fs from 'fs';
import path from 'path';
import https from 'https';

const ROOT = path.join(import.meta.dirname, '..', '..');
const CACHE = path.join(import.meta.dirname, '.cache', 'tafsir');
const OUT = path.join(import.meta.dirname, 'tafsir-units.json');
const MIRROR = 'https://github.com/MihrabHQ/Mihrab/releases/download';

/** The edition ids, read off the app's own registry so the two never drift. */
function editions() {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'quran', 'tafsir.ts'), 'utf8');
  const list = src.slice(src.indexOf('export const TAFSIR_EDITIONS'));
  return [...list.matchAll(/^\s+id: '([^']+)'/gm)].map(m => m[1]);
}

function get(url: any, hops = 0) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { 'User-Agent': 'Mihrab-build' } }, (res: any) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && hops < 5) {
          res.resume();
          return resolve(get(res.headers.location, hops + 1));
        }
        if (res.statusCode === 404) return res.resume(), resolve(null);
        if (res.statusCode !== 200) return res.resume(), reject(new Error(`${res.statusCode} ${url}`));
        const chunks: any = [];
        res.on('data', (c: any) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      })
      .on('error', reject);
  });
}

/** One edition's surah as an array of texts by ayah (index 0 = ayah 1), or null. */
async function surahOf(edition: string, surah: number) {
  const file = path.join(CACHE, edition, `${surah}.json`);
  if (!fs.existsSync(file)) {
    const body: any = await get(`${MIRROR}/data-tafsir-${edition}/${surah}.json`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body ?? 'null');
  }
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!data) return null;
  // Quran.com corpus files are an array of rows; the Tanzil editions are
  // alquran.cloud's own answer, with the rows under data.ayahs.
  const rows = Array.isArray(data) ? data : data.ayahs ?? data.data?.ayahs ?? [];
  return rows.map((r: { text: any; }) => (typeof r === 'string' ? r : r.text ?? '').trim());
}

const NAMING = /^تسمية السورة/;

function unitOf(texts: string | any[], ayah: number) {
  const t = texts[ayah - 1];
  if (!t) return { missing: true };
  let from = ayah;
  let to = ayah;
  while (from > 1 && texts[from - 2] === t) from--;
  while (to < texts.length && texts[to] === t) to++;
  if (from === ayah && to === ayah) return null;
  return NAMING.test(t) ? { naming: [from, to] } : [from, to];
}

async function main() {
  const anchors: any = new Set();
  for (const f of ['daily-draft.json', 'daily-picks.json']) {
    const p = path.join(import.meta.dirname, f);
    if (!fs.existsSync(p)) continue;
    for (const x of JSON.parse(fs.readFileSync(p, 'utf8')).picks ?? []) anchors.add(`${x.s}:${x.a}`);
  }
  if (!anchors.size) {
    console.error('No anchors: write scripts/quran/daily-draft.json or daily-picks.json first.');
    process.exit(1);
  }
  const surahs: any = [...new Set([...anchors].map((k) => Number(k.split(':')[0])))].sort((a: any, b: any) => a - b);
  const eds = editions();
  const out: any = {};
  let fetched = 0;
  for (const ed of eds) {
    for (const s of surahs) {
      const texts = await surahOf(ed, s);
      fetched++;
      for (const k of anchors) {
        const [as, aa] = k.split(':').map(Number);
        if (as !== s) continue;
        const u = texts ? unitOf(texts, aa) : { missing: true };
        if (u) (out[k] ??= {})[ed] = u;
      }
    }
  }
  const sorted = Object.fromEntries(
    Object.keys(out)
      .sort((x: any, y: any) => x.split(':')[0] - y.split(':')[0] || x.split(':')[1] - y.split(':')[1])
      .map(k => [k, out[k]]),
  );
  fs.writeFileSync(OUT, `${JSON.stringify({ note: 'Written by scripts/quran/tafsir-units.ts; do not edit.', editions: eds, units: sorted }, null, 1)}\n`);
  console.log(`${eds.length} editions × ${surahs.length} surahs (${fetched} files); ${Object.keys(sorted).length} of ${anchors.size} anchors have a group, an artefact or a gap somewhere`);
}

main().catch(e => {
  console.error(e.message);
  process.exit(1);
});

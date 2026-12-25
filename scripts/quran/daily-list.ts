#!/usr/bin/env node
/**
 * The ayah of the day's list, and the document a reviewer reads
 * (docs/daily-cards-plan.md §1.4, §12.4).
 *
 *   node scripts/quran/daily-list.ts --draft   # review document from daily-draft.json (before picking)
 *   node scripts/quran/daily-list.ts           # src/quran/daily-list.json + review document from daily-picks.json
 *   node scripts/quran/daily-list.ts --check   # exits 1 if the written list is not what this writes
 *
 * ── WHAT DECIDES ───────────────────────────────────────────────────────
 *
 * Only `scripts/quran/daily-picks.json`, which Hassan writes, by moving rows
 * out of the draft or editing them. Each pick:
 *   { s, a, unit?: [from, to], area, scene? }   — Ḥafṣ numbering throughout
 * `unit` is the consecutive ayat that complete the anchor, where that is
 * more than the anchor alone.
 *
 * ── THE TAFSIR'S OWN UNIT ──────────────────────────────────────────────
 *
 * An edition that writes one commentary for several ayat (tafsir-units.ts
 * reads those groups) shows its commentary beside the ayat it explains, so
 * for that edition the card's unit is the UNION of the pick's unit and the
 * edition's group: never less than either. The list carries each edition's
 * group where it widens the unit, so the app needs no tafsir file to know
 * it; whether the union is over the cap (5) the app decides, and does not
 * offer that edition for that day.
 *
 * The review document tests the bar rather than listing picks: for each it
 * shows the unit, the ayah before and after it, the reference tafsir (the
 * English and Arabic Al-Mukhtasar) for every ayah of the unit, and every
 * edition whose group widens it.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(import.meta.dirname, '..', '..');
const LIST = path.join(ROOT, 'src', 'quran', 'daily-list.json');
const REVIEW = path.join(ROOT, 'docs', 'quran', 'daily-review.md');
const CACHE = path.join(import.meta.dirname, '.cache', 'tafsir');
const MAX_UNIT = 5;
const AREAS = ['mercy', 'gratitude', 'patience', 'trust', 'character', 'justice', 'signs', 'remembrance', 'knowledge', 'hope'];
const AREA_NAMES: any = {
  mercy: 'Mercy & forgiveness', gratitude: 'Gratitude', patience: 'Patience & hardship', trust: 'Trust in Allah',
  character: 'Character', justice: 'Justice & honesty', signs: 'Signs in creation', remembrance: 'Remembrance & prayer',
  knowledge: 'Knowledge & reflection', hope: 'Hope & ease',
};

const read: any = (p: fs.PathOrFileDescriptor) => JSON.parse(fs.readFileSync(p, 'utf8'));
import { surahArabic as surah } from './arabic.ts';
const tafsirCache = new Map<any, any>();
function tafsir(edition: string, s: any) {
  const k = `${edition}/${s}`;
  if (!tafsirCache.has(k)) {
    const f = path.join(CACHE, edition, `${s}.json`);
    let rows = null;
    if (fs.existsSync(f)) {
      const d = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (d) rows = (Array.isArray(d) ? d : d.ayahs ?? d.data?.ayahs ?? []).map((r: { text: any; }) => (typeof r === 'string' ? r : r.text ?? '').trim());
    }
    tafsirCache.set(k, rows);
  }
  return tafsirCache.get(k);
}

/** The edition groups that widen a pick's unit: { edition: [from, to] }, artefacts and gaps left out. */
function wideningGroups(units: { [x: string]: any; }, s: any, a: any, unit: any[]) {
  const out: any = {};
  for (const [ed, u] of Object.entries<any>(units[`${s}:${a}`] ?? {})) {
    if (!Array.isArray(u)) continue;
    const from = Math.min(u[0], unit[0]);
    const to = Math.max(u[1], unit[1]);
    if (from !== unit[0] || to !== unit[1]) out[ed] = u;
  }
  return out;
}

function validate(picks: any, names: string | any[]) {
  const errors = [];
  const seen = new Set<any>();
  for (const p of picks) {
    const id = `${p.s}:${p.a}`;
    const count = surah(p.s)?.length ?? 0;
    const [from, to] = p.unit ?? [p.a, p.a];
    if (seen.has(id)) errors.push(`${id}: twice`);
    seen.add(id);
    if (!(p.a >= 1 && p.a <= count)) errors.push(`${id}: no such ayah`);
    if (!(from <= p.a && p.a <= to && from >= 1 && to <= count)) errors.push(`${id}: unit ${from}–${to}`);
    if (to - from + 1 > MAX_UNIT) errors.push(`${id}: unit of ${to - from + 1}`);
    if (!names.includes(p.area)) errors.push(`${id}: area ${p.area}`);
    // Al-Fātiḥah's basmalah has no ayah of its own in the counts that do not
    // number it (Warsh, Qālūn, al-Dūrī, al-Sūsī): a unit starting there would
    // show "al-ḥamdu li-llāh" under a basmalah (docs/daily-cards-plan.md §1.7).
    if (p.s === 1 && from === 1) errors.push(`${id}: a unit may not start at al-Fātiḥah's basmalah`);
  }
  return errors;
}

function reviewDocument(picks: any[], units: { [x: string]: any; }, { draft }: { draft: boolean; }) {
  const sahih: any = read(path.join(ROOT, 'assets', 'quran', 'translations', 'en.sahih.json'));
  // The surah names, read off the app's own registry so the two never drift.
  const quranTs = fs.readFileSync(path.join(ROOT, 'src', 'quran', 'quran.ts'), 'utf8');
  const meta = [...quranTs.matchAll(/number: (\d+), romanized: '([^']+)'/g)].map(m => m[2]);
  const L: any = [];
  L.push(`# The ayah of the day — ${draft ? 'first pass, for review' : 'the list'}`);
  L.push('');
  L.push(`Written by \`scripts/quran/daily-list.ts\`${draft ? ' --draft' : ''}; do not edit. The bar is`);
  L.push('docs/daily-cards-plan.md §1.2: a pick passes when its plain reading, its');
  L.push('tafsir and the ayat around it all agree.');
  L.push('');
  if (draft) {
    L.push('**This is a draft and decides nothing.** To pick: copy the rows you keep');
    L.push('from `scripts/quran/daily-draft.json` into `scripts/quran/daily-picks.json`');
    L.push('as `{ "s", "a", "unit", "area", "scene" }` (drop `unit` when it is the');
    L.push('anchor alone), change anything you disagree with, then run');
    L.push('`node scripts/quran/daily-list.ts`.');
    L.push('');
  }
  const flagged = picks.filter((p) => p.flag).length;
  const widened = picks.filter((p) => Object.keys(wideningGroups(units, p.s, p.a, p.unit ?? [p.a, p.a])).length).length;
  L.push(`${picks.length} ${draft ? 'proposals' : 'picks'}; ${flagged} inside a flagged range; ${widened} with an edition that explains more ayat than the unit.`);
  L.push('');
  L.push('| Area | Count |');
  L.push('|---|---|');
  for (const a of AREAS) L.push(`| ${AREA_NAMES[a]} | ${picks.filter((p: any) => p.area === a).length} |`);
  L.push('');
  for (const area of AREAS) {
    const list: any = picks.filter((p: any) => p.area === area);
    if (!list.length) continue;
    L.push(`## ${AREA_NAMES[area]}`);
    L.push('');
    for (const p of list) {
      const [from, to] = p.unit ?? [p.a, p.a];
      const count = surah(p.s).length;
      const name = meta[p.s - 1];
      const ref = from === to ? `${p.s}:${from}` : `${p.s}:${from}–${to}`;
      L.push(`### ${ref} · ${name}${p.scene ? ` · scene: ${p.scene}` : ''}`);
      L.push('');
      if (p.flag) L.push(`> ⚑ Inside a flagged range: ${p.flag}.`);
      if (p.flag) L.push('');
      if (p.why) L.push(`**Why:** ${p.why}`);
      if (p.plain) L.push(`**Read with no background:** ${p.plain}`);
      if (p.why || p.plain) L.push('');
      const ar = [];
      const en = [];
      for (let x = from; x <= to; x++) {
        ar.push(`${surah(p.s)[x - 1]} ﴿${x}﴾`);
        en.push(`(${x}) ${sahih[p.s][x]}`);
      }
      L.push(`<div dir="rtl" lang="ar">${ar.join(' ')}</div>`);
      L.push('');
      L.push(en.join(' '));
      L.push('');
      const before = from > 1 ? `(${from - 1}) ${sahih[p.s][from - 1]}` : '— the start of the surah';
      const after = to < count ? `(${to + 1}) ${sahih[p.s][to + 1]}` : '— the end of the surah';
      L.push(`<details><summary>Context and tafsir</summary>`);
      L.push('');
      L.push(`**Before:** ${before}`);
      L.push('');
      L.push(`**After:** ${after}`);
      L.push('');
      for (const [ed, label] of [['en-tafsir-al-mukhtasar', 'Al-Mukhtasar (English)'], ['ar-tafsir-al-mukhtasar', 'Al-Mukhtasar (Arabic)']]) {
        const rows = tafsir(ed, p.s);
        if (!rows) {
          L.push(`**${label}:** not downloaded (run scripts/quran/tafsir-units.ts).`);
          L.push('');
          continue;
        }
        const parts = [];
        let last = null;
        for (let x = from; x <= to; x++) {
          const t = rows[x - 1];
          if (t && t !== last) parts.push(`(${x}) ${t}`);
          last = t;
        }
        L.push(`**${label}:**${ed.startsWith('ar') ? ' <span dir="rtl" lang="ar">' : ' '}${parts.join(' ')}${ed.startsWith('ar') ? '</span>' : ''}`);
        L.push('');
      }
      const wide = wideningGroups(units, p.s, p.a, [from, to]);
      if (Object.keys(wide).length) {
        L.push('**Editions that explain more than the unit** (the card shows their union; over 5 ayat, that edition is not offered that day):');
        L.push('');
        for (const [ed, g] of Object.entries<any>(wide)) {
          const u0: any = Math.min(g[0], from);
          const u1: any = Math.max(g[1], to);
          L.push(`- \`${ed}\`: groups ${g[0]}–${g[1]} → card ${u0}–${u1}${u1 - u0 + 1 > MAX_UNIT ? ' — **not offered** (over 5)' : ''}`);
        }
        L.push('');
      }
      const gaps = Object.entries<any>(units[`${p.s}:${p.a}`] ?? {}).filter(([, u]: any) => u && u.missing);
      if (gaps.length) {
        L.push(`*No text for this ayah, so not offered that day:* ${gaps.map(([e]) => `\`${e}\``).join(', ')}`);
        L.push('');
      }
      const artefacts = Object.entries<any>(units[`${p.s}:${p.a}`] ?? {}).filter(([, u]: any) => u && u.naming);
      if (artefacts.length) {
        L.push(`*Naming-note artefact, not a group:* ${artefacts.map(([e, u]: any) => `\`${e}\` ${u.naming[0]}–${u.naming[1]}`).join(', ')}`);
        L.push('');
      }
      L.push('</details>');
      L.push('');
    }
  }
  return `${L.join('\n')}\n`;
}

function main() {
  const draft = process.argv.includes('--draft');
  const check = process.argv.includes('--check');
  const unitsFile = path.join(import.meta.dirname, 'tafsir-units.json');
  const units = fs.existsSync(unitsFile) ? read(unitsFile).units : {};

  if (draft) {
    const d: any = read(path.join(import.meta.dirname, 'daily-draft.json'));
    const errors = validate(d.picks, AREAS);
    if (errors.length) throw new Error(errors.join('\n'));
    fs.mkdirSync(path.dirname(REVIEW), { recursive: true });
    fs.writeFileSync(REVIEW, reviewDocument(d.picks, units, { draft: true }));
    console.log(`review document for ${d.picks.length} proposals → ${path.relative(ROOT, REVIEW)}`);
    return;
  }

  const picksFile: any = read(path.join(import.meta.dirname, 'daily-picks.json'));
  const picks = picksFile.picks;
  const errors = validate(picks, AREAS);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  const list = {
    note: 'The ayah of the day. Written by scripts/quran/daily-list.ts from scripts/quran/daily-picks.json; do not edit. Ḥafṣ numbering throughout (docs/daily-cards-plan.md §1.7).',
    reviewed: picksFile.reviewed === true,
    areas: AREAS,
    picks: picks.map((p: { unit: any[]; a: any; s: any; area: any; scene: any; }) => {
      const unit = p.unit ?? [p.a, p.a];
      const groups = wideningGroups(units, p.s, p.a, unit);
      return {
        s: p.s,
        a: p.a,
        ...(unit[0] !== p.a || unit[1] !== p.a ? { unit } : {}),
        area: p.area,
        ...(p.scene ? { scene: p.scene } : {}),
        ...(Object.keys(groups).length ? { groups } : {}),
      };
    }),
  };
  const text = `${JSON.stringify(list)}\n`;
  if (check) {
    if (!fs.existsSync(LIST) || fs.readFileSync(LIST, 'utf8') !== text) {
      console.error('src/quran/daily-list.json is stale: run node scripts/quran/daily-list.ts');
      process.exit(1);
    }
    return;
  }
  fs.writeFileSync(LIST, text);
  // Nothing picked yet: the review document is still the draft's, and stays.
  if (picks.length) {
    fs.mkdirSync(path.dirname(REVIEW), { recursive: true });
    fs.writeFileSync(REVIEW, reviewDocument(picks, units, { draft: false }));
  }
  console.log(`${picks.length} picks → ${path.relative(ROOT, LIST)} (reviewed: ${list.reviewed})`);
}

main();

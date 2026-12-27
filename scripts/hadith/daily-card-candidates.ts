#!/usr/bin/env node
/**
 * The hadith of the day, re-drawn for cards (docs/daily-cards-plan.md §6,
 * §12.8 step 2): the candidates for Hassan's re-review (STOP 3).
 *
 *   node scripts/hadith/daily-card-candidates.ts              # reads build/hadith/v1/
 *   node scripts/hadith/daily-card-candidates.ts --packs <dir>
 *
 * Writes docs/hadith/daily-card-review.md and
 * scripts/hadith/daily-card-draft.json. Changes nothing the app reads:
 * src/hadith/daily-list.json stays as daily-list.ts writes it from today's
 * picks until the re-review is done, and then daily-list.ts takes these
 * caps as its rule.
 *
 * ── THE RULE ───────────────────────────────────────────────────────────
 *
 * THE POOL (D43, 2026-12-15): every HadeethEnc entry whose Arabic grade is
 * exactly "صحيح" and whose Arabic attribution names al-Bukhārī or Muslim
 * ("رواه البخاري", "رواه مسلم", "متفق عليه", with or without another
 * book beside them). "Agreed upon" alone (both, unqualified) left 90
 * candidates at these caps; this pool leaves about 200. A candidate
 *   • passes daily-list.ts's topic rule (INCLUDE / EXCLUDE), with no
 *     length limit of its own;
 *   • is not withheld (src/hadith/withheld.json);
 *   • and, in EVERY app language whose pack has it (the Arabic pack
 *     included), its hadith is ≤ HADITH_WORDS words and its explanation
 *     ≤ EXPLANATION_WORDS — Chinese counted as characters ÷ 2 (§12.2).
 *     90 is the ayah card's own cap on its translation: HadeethEnc's
 *     English opens with the chain ("Abu Hurayrah (may Allah be pleased
 *     with him) reported that the Messenger of Allah (may Allah's peace and
 *     blessings be upon him) said:", ~20 words), which may not be cut.
 *     A card never pages a hadith, so a hadith one language cannot fit is
 *     out for everyone; the review names the language that excluded it.
 *   • A hadith that fits everywhere but whose explanation does not is
 *     listed apart (D42): picked, its card offers no explanation.
 *   • ONE ID PER HADITH. HadeethEnc holds some hadith twice under two ids
 *     (a review on 2026-12-15 found 65018 / 66524; the script then found
 *     five pairs). Two ids are the same hadith when the Prophet's words
 *     (the Arabic inside «…», or the whole text where there are none),
 *     letters only, are identical, or their English titles are. The one
 *     kept is today's pick if either is, else the "Agreed upon" one, else
 *     the first in HadeethEnc's order; the other is listed as a duplicate
 *     and is not a candidate, so the cycle cannot show it twice.
 * English must have it (the app's fallback language).
 */

import fs from 'fs';
import path from 'path';
import { candidates, EXCLUDE, INCLUDE } from './daily-list.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const args = process.argv.slice(2);
const at = args.indexOf('--packs');
const PACKS = at >= 0 ? args[at + 1] : path.join(ROOT, 'build', 'hadith', 'v1');
const REVIEW = path.join(ROOT, 'docs', 'hadith', 'daily-card-review.md');
const DRAFT = path.join(import.meta.dirname, 'daily-card-draft.json');

const APP_LANGS = ['en', 'sv', 'ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ru', 'tr', 'ur', 'zh'];
const HADITH_WORDS = 90;
const EXPLANATION_WORDS = 140;
/** The two Ṣaḥīḥs, named in an entry's Arabic attribution. */
const TWO_SAHIHS = /البخاري|مسلم|متفق عليه/;
const SAHIH = 'صحيح';

/** Words, or for Chinese, characters (no spaces or punctuation) ÷ 2. */
function length(text: any, lang: string) {
  const s = String(text ?? '').trim();
  if (!s) return 0;
  if (lang === 'zh') return Math.ceil(s.replace(/[\s\p{P}]/gu, '').length / 2);
  return s.split(/\s+/).length;
}

function load(rel: string) {
  const p = path.join(PACKS, rel);
  if (!fs.existsSync(p)) {
    console.error(`No pack at ${p}. Run node scripts/hadith/build-packs.ts, or pass --packs <dir>.`);
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

/** Why a hadith is too long for a card, in the first language that says so; null if it fits in all. */
function tooLong(id: any, packs: { [x: string]: { get: (arg0: any) => any; }; }) {
  const causes = [];
  for (const lang of APP_LANGS) {
    const e = packs[lang].get(id);
    if (!e) continue;
    const h = length(e.h, lang);
    const x = length(e.e, lang);
    if (h > HADITH_WORDS) causes.push({ lang, field: 'hadith', n: h });
    if (x > EXPLANATION_WORDS) causes.push({ lang, field: 'explanation', n: x });
  }
  return causes;
}

const letters = (s: string) => String(s ?? '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/[^\p{L}]/gu, '');
/** The Prophet's words, letters only: the Arabic inside «…», or all of it. */
const matnKey = (h: any) => {
  const m = String(h ?? '').match(/«([^»]+)»/);
  return letters(m ? m[1] : h);
};

const cell = (s: string) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const quote = (s: any) => String(s ?? '').trim().split(/\r?\n/).filter(l => l.trim()).map(l => `> ${l.trim()}`).join('\n>\n');
const causeText = (c: { lang: any; field: any; n: any; }) => `${c.lang} ${c.field} ${c.n}${c.lang === 'zh' ? ' (chars ÷ 2)' : ' words'}`;

function main() {
  const agreed = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'hadith', 'agreed.json'), 'utf8')).ids;
  const withheld = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'hadith', 'withheld.json'), 'utf8')).henc ?? []);
  const agreedSet = new Set(agreed);
  const picks = new Set(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'daily-picks.json'), 'utf8')).picks);

  const en = load('henc/all/en.json');
  const tree = load('categories/en.json');
  const packs: any = {};
  for (const lang of APP_LANGS) packs[lang] = new Map(load(`henc/all/${lang}.json`).entries.map((e: { id: any; }) => [e.id, e]));

  // The pool, in HadeethEnc's own order (the English pack's).
  const inPool = (id: unknown) => {
    const a = packs.ar.get(id);
    return a && String(a.g ?? '').trim() === SAHIH && TWO_SAHIHS.test(String(a.a ?? '')) && !withheld.has(id);
  };
  const pool = en.entries.map((e: { id: { id: any; }; }) => e.id).filter(inPool);
  const topical = candidates(pool, en, tree, Infinity);
  // One id per hadith.
  const rank: any = (c: { id: any; area?: any; title?: string; topics?: any; }) => (picks.has(c.id) ? 0 : agreedSet.has(c.id) ? 1 : 2);
  const keyOf = new Map();
  const dupOf = new Map();
  for (const c of [...topical].sort((a, b) => rank(a) - rank(b))) {
    const keys = [`m:${matnKey(packs.ar.get(c.id)?.h)}`, `t:${letters(c.title).toLowerCase()}`].filter(k => k.length > 4);
    const seen = keys.map(k => keyOf.get(k)).find(Boolean);
    if (seen) dupOf.set(c.id, seen);
    else for (const k of keys) keyOf.set(k, c.id);
  }
  const byTopic = topical.filter(c => !dupOf.has(c.id));
  const pass = [];
  const noExplanation = [];
  const fail = [];
  for (const c of byTopic) {
    const causes = tooLong(c.id, packs);
    const langs = APP_LANGS.filter(l => packs[l].has(c.id));
    const row = { ...c, causes, langs };
    if (!causes.length) pass.push(row);
    else if (causes.every(x => x.field === 'explanation')) noExplanation.push(row);
    else fail.push(row);
  }

  const draft = {
    note: 'Candidates for the hadith of the day on cards (docs/daily-cards-plan.md §6). Written by scripts/hadith/daily-card-candidates.ts; Hassan picks from them into scripts/hadith/daily-picks.json. Not read by the app.',
    rule: { pool: 'HadeethEnc, graded صحيح, reported by al-Bukhārī or Muslim', include: INCLUDE, exclude: EXCLUDE, hadithWords: HADITH_WORDS, explanationWords: EXPLANATION_WORDS, languages: APP_LANGS },
    retrieved: en.retrieved,
    candidates: [
      ...pass.map(c => ({ id: c.id, area: c.area, langs: c.langs, picked: picks.has(c.id), explanation: true })),
      ...noExplanation.map(c => ({ id: c.id, area: c.area, langs: c.langs, picked: picks.has(c.id), explanation: false })),
    ],
  };

  const keptPicks = pass.filter(c => picks.has(c.id));
  const keptBare = noExplanation.filter(c => picks.has(c.id));
  const lostPicks = fail.filter(c => picks.has(c.id));
  const gonePicks = [...picks].filter(id => !byTopic.some(c => c.id === id));
  void agreed;
  const L = [];
  L.push('# The hadith of the day on cards — for review (STOP 3)');
  L.push('');
  L.push('Written by `scripts/hadith/daily-card-candidates.ts`; do not edit. HadeethEnc’s');
  L.push(`texts as of ${en.retrieved}. The plan is docs/daily-cards-plan.md §6.`);
  L.push('');
  L.push('**How to pick:** put the ids you keep in `scripts/hadith/daily-picks.json`');
  L.push('(`picks`), set `reviewed: true` when you are done, and tell the agent:');
  L.push('`daily-list.ts` then takes these caps as its rule and rebuilds the list.');
  L.push('The bar is §1.2’s: complete alone, needs no ruling explained, reads');
  L.push('well to someone with no background.');
  L.push('');
  L.push('## Summary');
  L.push('');
  L.push(`- The same hadith under two ids, the second set aside (one per hadith): ${dupOf.size}.`);
  L.push(`- The pool (D43): HadeethEnc entries graded ṣaḥīḥ that al-Bukhārī or Muslim report: ${pool.length} (of them "Agreed upon": ${pool.filter((id: unknown) => agreedSet.has(id)).length}). Through the topic rule: ${byTopic.length}.`);
  L.push(`- Fit one card in every language that has them (hadith ≤ ${HADITH_WORDS} words, explanation ≤ ${EXPLANATION_WORDS}; Chinese characters ÷ 2): **${pass.length}**.`);
  L.push(`- Whose hadith fits but whose explanation does not, offered with the explanation off (D42): **${noExplanation.length}**.`);
  L.push(`- Of today's ${picks.size} picks: ${keptPicks.length} fit with their explanation, ${keptBare.length} without it, ${lostPicks.length} are too long somewhere, ${gonePicks.length} no longer pass the topic rule.`);
  const inAll = pass.filter(c => c.langs.length === APP_LANGS.length).length;
  L.push(`- In all 13 app languages: ${inAll} of the ${pass.length}. The rest show English to readers whose language lacks them, as the hadith of the day does today.`);
  L.push('');
  const show = (list: { causes: { lang: string; field: string; n: number; }[]; langs: string[]; id: any; area: any; title: string; topics: any; }[], withExplanation: boolean) => {
    for (const c of list) {
      const e = packs.en.get(c.id);
      const ar = packs.ar.get(c.id);
      L.push('');
      L.push(`### ${c.id}${picks.has(c.id) ? ' **[picked]**' : ''} · ${cell(c.title)}`);
      L.push('');
      L.push(`Reported by: ${cell(e.a ?? ar?.a ?? '')}${agreedSet.has(c.id) ? ' · "Agreed upon"' : ''}`);
      L.push(`Topics: ${cell(c.topics.join('; '))} · languages: ${c.langs.length}/13 (${c.langs.join(' ')})${e.g ? ` · grade: ${cell(e.g)}` : ''}`);
      if (!withExplanation) L.push(`Explanation too long: ${c.causes.map(causeText).join('; ')}`);
      L.push('');
      if (ar?.h || e.ar) {
        L.push(quote(ar?.h ?? e.ar));
        L.push('');
      }
      L.push(quote(e.h));
      if (withExplanation) {
        L.push('');
        L.push('Explanation (HadeethEnc):');
        L.push('');
        L.push(quote(e.e));
      }
    }
  };
  L.push(`## Candidates (${pass.length})`);
  L.push('');
  L.push('Today\u2019s picks are marked **[picked]**.');
  show(pass, true);
  L.push('');
  L.push(`## Candidates without their explanation (${noExplanation.length}, D42)`);
  L.push('');
  L.push('The hadith fits a card in every language; HadeethEnc\u2019s explanation does not, so a');
  L.push('card of one of these offers no explanation toggle.');
  show(noExplanation, false);
  L.push('');
  L.push(`## Today's picks that a card cannot hold (${lostPicks.length})`);
  L.push('');
  L.push('| id | title | first cause | every cause |');
  L.push('|---|---|---|---|');
  for (const c of lostPicks) L.push(`| ${c.id} | ${cell(c.title)} | ${causeText(c.causes[0])} | ${c.causes.map(causeText).join('; ')} |`);
  if (gonePicks.length) {
    L.push('');
    L.push(`## Today's picks the topic rule no longer passes (${gonePicks.length})`);
    L.push('');
    L.push(gonePicks.join(', '));
  }
  L.push('');
  L.push(`## The same hadith under another id (${dupOf.size}, not candidates)`);
  L.push('');
  L.push('| set aside | kept | title |');
  L.push('|---|---|---|');
  for (const [dup, kept] of dupOf) L.push(`| ${dup}${picks.has(dup) ? ' (picked today)' : ''} | ${kept} | ${cell(en.entries.find((e: any) => e.id === dup)?.t)} |`);
  L.push('');
  L.push(`## Too long for one card (${fail.length - lostPicks.length} more, not picked today)`);
  L.push('');
  L.push('| id | title | first cause |');
  L.push('|---|---|---|');
  for (const c of fail.filter(c => !picks.has(c.id))) L.push(`| ${c.id} | ${cell(c.title)} | ${causeText(c.causes[0])} |`);
  L.push('');

  fs.mkdirSync(path.dirname(REVIEW), { recursive: true });
  fs.writeFileSync(REVIEW, L.join('\n'));
  fs.writeFileSync(DRAFT, `${JSON.stringify(draft, null, 1)}\n`);
  console.log(
    `pool ${pool.length} · ${byTopic.length} by topic (${dupOf.size} duplicates set aside) · ${pass.length} fit a card (${inAll} in all 13) · ${noExplanation.length} without explanation · picks kept ${keptPicks.length}+${keptBare.length}, too long ${lostPicks.length}, off-topic ${gonePicks.length}`,
  );
  console.log(`wrote ${path.relative(ROOT, REVIEW)} and ${path.relative(ROOT, DRAFT)}`);
}

if (process.argv[1] === import.meta.filename) main();
export { length, HADITH_WORDS, EXPLANATION_WORDS };

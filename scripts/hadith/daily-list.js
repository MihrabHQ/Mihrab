#!/usr/bin/env node
/**
 * The hadith of the day's list: hadith that read well alone, on a card or
 * in a notification nobody asked for — not rulings out of their context.
 *
 *   node scripts/hadith/daily-list.js                  # reads build/hadith/v1/
 *   node scripts/hadith/daily-list.js --packs <dir>    # or this folder of packs (henc/all/en.json, categories/en.json)
 *   node scripts/hadith/daily-list.js --check          # exits 1 if what is written is not what this writes
 *
 * Writes src/hadith/daily-list.json (the ids, in "Agreed upon"'s order, each
 * with its subject area — the second level of HadeethEnc's tree its first
 * chosen topic is under, which the day's order uses to keep two days
 * running apart, src/hadith/daily.ts) and
 * docs/hadith/daily-review.md (every candidate, picked or not, with its
 * title and topics — what a reviewer reads).
 *
 * ── TWO STEPS ──────────────────────────────────────────────────────────
 *
 * 1. THE RULE makes the candidates, from HadeethEnc's own topic tags. Of
 *    the entries in "Agreed upon" (agreed.json: both Ṣaḥīḥs, graded
 *    ṣaḥīḥ — so soundness is never the question), a candidate
 *      • has an English text (the app's fallback language),
 *      • is no longer than LONGEST characters in English (a card, not a page),
 *      • is tagged with at least one topic under INCLUDE — virtues, morals,
 *        manners, remembrance and supplication, the heart-softeners, belief
 *        in Allah's lordship, the prophets and the Prophet ﷺ, the hereafter,
 *        the decree's levels, the excellence of the Qur'an, the Prophet's
 *        qualities —
 *      • and with none under EXCLUDE: jurisprudence beyond worship, funerals
 *        and jihad within it, punishments and crimes, "names and rulings",
 *        allegiance and sects, politics, battles and history, the portents
 *        of the Hour, the grave, visions, travel rulings, and the oneness of
 *        worship and of the attributes (theology rather than the heart).
 *    Worship itself (prayer, fasting…) is neither: a hadith on prayer is a
 *    candidate when it is also a virtue.
 *
 * 2. THE PICKS are made by reading (scripts/hadith/daily-picks.json): of the
 *    candidates, the ones that are complete alone and need no ruling
 *    explained. A tag cannot tell toilet manners from kindness to children,
 *    or a scene of the Fire from the tent of pearl in Paradise. A pick that
 *    stops being a candidate (the packs change) fails the build: it is
 *    named, and taken out or kept by a reader, not by this script.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'src', 'hadith', 'daily-list.json');
const REVIEW = path.join(ROOT, 'docs', 'hadith', 'daily-review.md');
const PICKS = path.join(__dirname, 'daily-picks.json');
const AGREED = path.join(ROOT, 'src', 'hadith', 'agreed.json');
const args = process.argv.slice(2);
const at = args.indexOf('--packs');
const PACKS = at >= 0 ? args[at + 1] : path.join(ROOT, 'build', 'hadith', 'v1');
const CHECK = args.includes('--check');

// daily-rule:start
const LONGEST = 600;
/** Topics a candidate is drawn from (HadeethEnc's ids; a topic counts with everything under it). */
const INCLUDE = ['265', '266', '267', '268', '269', '72', '80', '81', '85', '86', '12', '406', '735'];
/** Topics that rule a hadith out, whatever else it is tagged with. */
const EXCLUDE = [
  '122', '123', '124', '125', '126', '127', '128', '129', '132', // jurisprudence beyond worship
  '135', '139', // funerals, jihad
  '65', '68', '69', '71', '2', // names and rulings, allegiance, sects, hadith sciences
  '327', '368', '403', '392', '405', // politics, history, battles, the Prophet's household matters and death
  '84', '83', '323', // portents of the Hour, the barzakh, the terrors of the grave
  '294', '292', // visions, travel rulings
  '73', '74', // the oneness of worship and of the names and attributes
];
// daily-rule:end

function candidates(agreedIds, en, tree, longest = LONGEST) {
  const parent = new Map(tree.items.map(r => [r[0], r[1]]));
  const name = new Map(tree.items.map(r => [r[0], r[2]]));
  const under = (id, set) => {
    for (let x = id, n = 0; x != null && n < 50; x = parent.get(x), n++) if (set.has(x)) return true;
    return false;
  };
  const include = new Set(INCLUDE);
  const exclude = new Set(EXCLUDE);
  const byId = new Map(en.entries.map(e => [e.id, e]));
  const out = [];
  for (const id of agreedIds) {
    const e = byId.get(id);
    if (!e || typeof e.h !== 'string' || e.h.length > longest) continue;
    const tags = Array.isArray(e.c) ? e.c : [];
    if (tags.some(t => under(t, exclude))) continue;
    if (!tags.some(t => under(t, include))) continue;
    // Its subject area: where in the tree its first topic among the chosen ones sits, one below the root.
    const chosen = tags.find(t => under(t, include)) ?? tags[0];
    let area = chosen;
    for (let n = 0; parent.get(area) != null && parent.get(parent.get(area)) != null && n < 50; n++) area = parent.get(area);
    out.push({ id, area, title: String(e.t ?? '').replace(/\s+/g, ' ').trim(), topics: tags.map(t => name.get(t) ?? t) });
  }
  return out;
}

const cell = s => String(s).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
function review(cands, picked, asOf) {
  const rows = list =>
    list.map(c => `| ${c.id} | ${cell(c.title.length > 160 ? `${c.title.slice(0, 157)}…` : c.title)} | ${cell(c.topics.join('; '))} |`).join('\n');
  const yes = cands.filter(c => picked.has(c.id));
  const no = cands.filter(c => !picked.has(c.id));
  return `# The hadith of the day — for review

Written by \`scripts/hadith/daily-list.js\`; do not edit. To change what is
shown, move ids in or out of \`scripts/hadith/daily-picks.json\` and run the
script. HadeethEnc's English titles, as of ${asOf}.

${cands.length} candidates by the rule (the script's header has it);
${yes.length} picked, ${no.length} not.

## Picked (${yes.length})

| id | title | topics |
|---|---|---|
${rows(yes)}

## Candidates not picked (${no.length})

| id | title | topics |
|---|---|---|
${rows(no)}
`;
}

function main() {
  const enPath = path.join(PACKS, 'henc', 'all', 'en.json');
  const treePath = path.join(PACKS, 'categories', 'en.json');
  for (const p of [enPath, treePath]) {
    if (!fs.existsSync(p)) {
      console.error(`No pack at ${p}. Run node scripts/hadith/build-packs.js, or pass --packs <dir>.`);
      process.exit(1);
    }
  }
  const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
  const tree = JSON.parse(fs.readFileSync(treePath, 'utf8'));
  const agreed = JSON.parse(fs.readFileSync(AGREED, 'utf8')).ids;
  const picksFile = JSON.parse(fs.readFileSync(PICKS, 'utf8'));
  const cands = candidates(agreed, en, tree);
  const candIds = new Set(cands.map(c => c.id));
  const picked = new Set(picksFile.picks);
  const strays = picksFile.picks.filter(id => !candIds.has(id));
  if (strays.length) {
    console.error(`Picked but no longer candidates (the packs or the rule changed): ${strays.join(', ')}. Take them out of daily-picks.json, or change the rule.`);
    process.exit(1);
  }
  if (picked.size !== picksFile.picks.length) {
    console.error('daily-picks.json names an id twice.');
    process.exit(1);
  }
  const file = {
    note:
      'The hadith of the day: hand-picked from candidates a rule draws from "Agreed upon" by HadeethEnc\'s topics. Written by scripts/hadith/daily-list.js from scripts/hadith/daily-picks.json; do not edit.',
    reviewed: picksFile.reviewed === true,
    ids: agreed.filter(id => picked.has(id)),
  };
  const areaOf = new Map(cands.map(c => [c.id, c.area]));
  file.areas = file.ids.map(id => areaOf.get(id));
  const text = `${JSON.stringify(file, null, 1)}\n`;
  const doc = review(cands, picked, en.retrieved ?? 'unknown');
  console.log(`${agreed.length} agreed upon · ${cands.length} candidates · ${file.ids.length} picked`);
  if (CHECK) {
    const same = (p, want) => fs.existsSync(p) && fs.readFileSync(p, 'utf8') === want;
    if (!same(OUT, text) || !same(REVIEW, doc)) {
      console.error('src/hadith/daily-list.json or docs/hadith/daily-review.md is not what this writes. Run node scripts/hadith/daily-list.js');
      process.exit(1);
    }
    return;
  }
  fs.mkdirSync(path.dirname(REVIEW), { recursive: true });
  fs.writeFileSync(OUT, text);
  fs.writeFileSync(REVIEW, doc);
  console.log(`wrote ${path.relative(ROOT, OUT)} and ${path.relative(ROOT, REVIEW)}`);
}

if (require.main === module) main();
module.exports = { candidates, INCLUDE, EXCLUDE, LONGEST };

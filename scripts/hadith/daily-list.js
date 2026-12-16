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
 * 1. THE RULE makes the candidates (since 2026-12-16 the card rule,
 *    docs/daily-cards-plan.md §6, D42/D43): every HadeethEnc entry graded
 *    ṣaḥīḥ that al-Bukhārī or Muslim reports, tagged with a topic under
 *    INCLUDE (virtues, morals, manners, remembrance and supplication, the
 *    heart-softeners, belief in Allah's lordship, the prophets and the
 *    Prophet ﷺ, the hereafter, the decree's levels, the excellence of the
 *    Qur'an, the Prophet's qualities) and none under EXCLUDE (jurisprudence
 *    beyond worship, funerals and jihad within it, punishments and crimes,
 *    "names and rulings", allegiance and sects, politics, battles and
 *    history, the portents of the Hour, the grave, visions, travel rulings,
 *    and the oneness of worship and of the attributes), whose hadith fits a
 *    card in every app language that has it. scripts/hadith/daily-card-
 *    candidates.js draws them into daily-card-draft.json; this script reads
 *    that, and refuses a draft made with other topics than these.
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
const DRAFT = path.join(__dirname, 'daily-card-draft.json');
const args = process.argv.slice(2);
const at = args.indexOf('--packs');
const PACKS = at >= 0 ? args[at + 1] : path.join(ROOT, 'build', 'hadith', 'v1');
const CHECK = args.includes('--check');

// daily-rule:start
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

function candidates(agreedIds, en, tree, longest = Infinity) {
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
    list.map(c => `| ${c.id}${c.explanation === false ? ' ¹' : ''} | ${cell(c.title.length > 160 ? `${c.title.slice(0, 157)}…` : c.title)} | ${cell(c.topics.join('; '))} |`).join('\n');
  const yes = cands.filter(c => picked.has(c.id));
  const no = cands.filter(c => !picked.has(c.id));
  return `# The hadith of the day — for review

Written by \`scripts/hadith/daily-list.js\`; do not edit. To change what is
shown, move ids in or out of \`scripts/hadith/daily-picks.json\` and run the
script. HadeethEnc's English titles, as of ${asOf}.

${cands.length} candidates by the rule (daily-card-candidates.js has it);
${yes.length} picked, ${no.length} not. ¹ Its explanation does not fit a
card, so its card is offered without it (D42).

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
  const picksFile = JSON.parse(fs.readFileSync(PICKS, 'utf8'));
  // The candidates are the card rule's (daily-card-candidates.js writes
  // them from the packs: the pool, the topics here, the word caps in every
  // language). This script no longer draws its own; it checks the draft was
  // made with this file's topics, so the two cannot drift apart.
  const draft = JSON.parse(fs.readFileSync(DRAFT, 'utf8'));
  const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  if (!same(draft.rule.include, INCLUDE) || !same(draft.rule.exclude, EXCLUDE)) {
    console.error('daily-card-draft.json was made with other topics than this file’s. Run node scripts/hadith/daily-card-candidates.js');
    process.exit(1);
  }
  const name = new Map(tree.items.map(r => [r[0], r[2]]));
  const byId = new Map(en.entries.map(e => [e.id, e]));
  const cands = draft.candidates.map(c => {
    const e = byId.get(c.id) ?? {};
    return {
      id: c.id,
      area: c.area,
      explanation: c.explanation !== false,
      title: String(e.t ?? '').replace(/\s+/g, ' ').trim(),
      topics: (Array.isArray(e.c) ? e.c : []).map(t => name.get(t) ?? t),
    };
  });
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
  const chosen = cands.filter(c => picked.has(c.id));
  const file = {
    note:
      'The hadith of the day: hand-picked from the hadith al-Bukhari or Muslim reports that HadeethEnc grades sahih, by its topics, that fit a card in every app language. Written by scripts/hadith/daily-list.js from scripts/hadith/daily-picks.json and daily-card-draft.json; do not edit.',
    reviewed: picksFile.reviewed === true,
    ids: chosen.map(c => c.id),
    areas: chosen.map(c => c.area),
    // D42: their explanation does not fit a card, so their card has none.
    noExplanation: chosen.filter(c => !c.explanation).map(c => c.id),
  };
  const text = `${JSON.stringify(file, null, 1)}\n`;
  const doc = review(cands, picked, en.retrieved ?? 'unknown');
  console.log(`${cands.length} candidates · ${file.ids.length} picked (${file.noExplanation.length} without their explanation)`);
  if (CHECK) {
    const ok = (p, want) => fs.existsSync(p) && fs.readFileSync(p, 'utf8') === want;
    if (!ok(OUT, text) || !ok(REVIEW, doc)) {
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
module.exports = { candidates, INCLUDE, EXCLUDE };

#!/usr/bin/env node
/**
 * Which authorities the app can be held to mihrab-methods' tree for, today — and, with --apply, the
 * correction lists a phone would take live for them.
 *
 * A phone takes a renewed correction list from mihrab-methods' main by itself, for the revision it
 * computes (src/providers/methodCurrency.ts). Nothing else arrives live: a new METHOD REVISION or a
 * changed list of places waits for Methods sync and a release. So an authority is held to the tree
 * when its revision and its places are the app's; any other is WAITING, set aside and named in the
 * report, never counted against the app.
 *
 *   node tools/app-vs-methods/live-lists.ts <mihrab-methods tree> [--apply]   → writes $OUT/waiting.json
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const TREE = path.resolve(process.argv[2] ?? '../mihrab-methods');
const APPLY = process.argv.includes('--apply');
const OUT = path.resolve(process.env.OUT ?? '/tmp/avm');
const read = (p: string) => fs.readFileSync(p, 'utf8');

// The place lists the app keeps under mihrab-methods' names, and the entries it leaves out: the sync's own.
const sync = read(path.join(ROOT, 'scripts/sync-methods.ts'));
// Read as data, not run: single quotes to double, bare keys quoted.
const asJson = (text: string) => JSON.parse(text.replace(/'/g, '"').replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":'));
const PLACES = asJson(sync.match(/^const PLACES(?:: any)? = (\[[^\]]*\]);/m)![1]);
const LEFT_OUT = asJson(sync.match(/^const LEFT_OUT(?:: any)? = (\{[^}]*\});/m)![1]);
/** A place list's authority, where its name does not begin with it. */
const AUTHORITY_OF: Record<string, string> = { kemenag: 'indonesia' };

const cert = JSON.parse(read(path.join(TREE, 'certification.json')));
const app = Object.fromEntries(
  [...read(path.join(ROOT, 'src/providers/methodRevisions.ts')).matchAll(/^\s+([a-z]+): (\d+),/gm)].map(m => [m[1], Number(m[2])]),
);

const waiting: Record<string, string> = {};
for (const [a, c] of Object.entries<any>(cert)) {
  if (app[a] != null && c.revision != null && app[a] !== c.revision)
    waiting[a] = `mihrab-methods computes revision ${c.revision}, the app ${app[a]}: waiting for Methods sync`;
}
for (const name of PLACES) {
  const src = path.join(TREE, 'data/places', `${name}.json`);
  const dest = path.join(ROOT, 'src/providers/data', `${name}.json`);
  if (!fs.existsSync(src) || !fs.existsSync(dest)) continue;
  let theirs = JSON.parse(read(src));
  if (LEFT_OUT[name]) theirs = theirs.filter((v: { id: number }) => !LEFT_OUT[name].includes(v.id));
  if (JSON.stringify(theirs) !== JSON.stringify(JSON.parse(read(dest)))) {
    const prefix = name.match(/^[a-z]+/)![0];
    const a = AUTHORITY_OF[prefix] ?? prefix;
    waiting[a] ??= `its places (${name}) changed in mihrab-methods: waiting for Methods sync`;
  }
}

let applied = 0;
if (APPLY) {
  for (const f of fs.readdirSync(path.join(TREE, 'data/corrections'))) {
    const a = f.replace(/(\.extra)?\.json$/, '');
    const dest = path.join(ROOT, 'src/providers/data', f.replace(/\.extra\.json$/, 'Extra.json').replace(/\.json$/, 'Corrections.json'));
    if (!fs.existsSync(dest) || waiting[a]) continue;
    const raw = read(path.join(TREE, 'data/corrections', f));
    if (JSON.stringify(JSON.parse(raw)) !== JSON.stringify(JSON.parse(read(dest)))) {
      fs.writeFileSync(dest, raw);
      applied++;
    }
  }
}

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'waiting.json'), JSON.stringify(waiting, null, 2));
for (const [a, why] of Object.entries(waiting)) console.log(`waiting: ${a} — ${why}`);
if (APPLY) console.log(`${applied} correction list(s) taken live from mihrab-methods, as a phone would`);

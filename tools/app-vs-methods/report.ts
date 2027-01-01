/**
 * Gathers every zone's result (`app.check.ts`) into one summary, OUT/summary.md, prints it, and
 * exits 1 when any time differs, or when an authority mihrab-methods certified was never checked.
 *
 *   OUT=/tmp/avm npx tsx tools/app-vs-methods/report.ts
 */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(process.env.OUT ?? '/tmp/avm');
type Result = {
  zone: string;
  counts: Record<string, { times: number; off: number }>;
  notCovered: Record<string, Record<string, number>>;
  offByPlace?: Record<string, Record<string, number>>;
  mismatches: { authority: string; place: string; date: string; asr: string; prayer: string; app: string; methods: string }[];
};

const expected = fs.readdirSync(OUT).filter(f => /^[a-z]+\.json$/.test(f) && f !== 'waiting.json').map(f => f.slice(0, -5));
const results = fs
  .readdirSync(OUT)
  .filter(f => f.startsWith('result-'))
  .map(f => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')) as Result);

const total: Record<string, { times: number; off: number; zones: string[] }> = {};
for (const r of results)
  for (const [a, c] of Object.entries(r.counts)) {
    const t = (total[a] ??= { times: 0, off: 0, zones: [] });
    t.times += c.times;
    t.off += c.off;
    t.zones.push(r.zone);
  }
const accepted: Record<string, Record<string, string>> = Object.fromEntries(
  expected.map(a => [a, (JSON.parse(fs.readFileSync(path.join(OUT, `${a}.json`), 'utf8')).notCoveredOk ?? {}) as Record<string, string>]),
);
/** Places the app's own source declined: [authority, place, days, why-accepted | undefined]. */
const declined = results.flatMap(r =>
  Object.entries(r.notCovered ?? {}).flatMap(([a, ps]) => Object.entries(ps).map(([k, n]) => [a, k, n, accepted[a]?.[k]] as const)),
);
const unexpected = declined.filter(d => !d[3]);
const waitingFile = path.join(OUT, 'waiting.json');
const waiting = (fs.existsSync(waitingFile) ? JSON.parse(fs.readFileSync(waitingFile, 'utf8')) : {}) as Record<string, string>;
/** Each authority in each of its zones: one that wrote no result (a run that crashed) was not checked, whatever the others say. */
const unchecked = expected.flatMap(a => {
  const places = (JSON.parse(fs.readFileSync(path.join(OUT, `${a}.json`), 'utf8')).places ?? {}) as Record<string, { tz: string }>;
  const missing = [...new Set(Object.values(places).map(v => v.tz))].filter(z => !results.some(r => r.zone === z && r.counts[a]));
  return !total[a]?.times ? [a] : missing.map(z => `${a} (${z})`);
});
const bad = Object.entries(total).filter(([a, t]) => t.off || unexpected.some(d => d[0] === a));

const lines = [
  "# The app against mihrab-methods",
  '',
  `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC. Every place mihrab-methods lists, every day of its ` +
    "certified span, through the app's own path with each Asr the app offers, on the phone's clock in the place's zone. " +
    'mihrab-methods is checked against the authorities\' tables every day, so a pass here means the app gives the tables\' minutes.',
  '',
  '| Authority | Times | Differ | Not covered | Zones |',
  '|---|---:|---:|---:|---|',
  ...Object.entries(total)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([a, t]) => {
      const nc = declined.filter(d => d[0] === a);
      const mark = bad.some(([b]) => b === a) ? '❌' : '✅';
      return `| ${mark} ${a} | ${t.times} | ${t.off} | ${nc.length ? `${nc.length}${nc.every(d => d[3]) ? ' (accepted)' : ''}` : 0} | ${t.zones.length} |`;
    }),
  ...unchecked.map(a => `| ❌ ${a} | 0 | — | — | none checked |`),
  ...Object.entries(waiting).map(([a, why]) => `| ⏸ ${a} | — | — | — | set aside: ${why} |`),
];
if (declined.length) {
  lines.push('', "## Places the app's own source declines", '', "The app would ask the network there. Accepted ones say why (tools/app-vs-methods/authorities.ts).", '');
  for (const [a, k, n, why] of declined) lines.push(`- ${why ? '✅' : '❌'} ${a} ${k} (${n} day×Asr)${why ? ` — ${why}` : ''}`);
}
const offPlaces = results.flatMap(r => Object.entries(r.offByPlace ?? {}).flatMap(([a, ps]) => Object.entries(ps).map(([k, n]) => `${a} ${k} (${n})`)));
if (offPlaces.length) lines.push('', `## Places that differ (${offPlaces.length})`, '', offPlaces.slice(0, 200).join(', ') + (offPlaces.length > 200 ? ', …' : ''));
const asideLines = expected.flatMap(a => {
  const e = JSON.parse(fs.readFileSync(path.join(OUT, `${a}.json`), 'utf8'));
  return [
    ...Object.entries((e.leftOut ?? {}) as Record<string, string>).map(([k, why]) => `- ${why.startsWith('OPEN') ? '⚠️' : '⏸'} ${a} ${k} — ${why}`),
    ...((e.daysAside ?? []) as { from: string; to: string; why: string }[]).map(d => `- ⏸ ${a} ${d.from} → ${d.to} — ${d.why}`),
    ...(e.appShift ? [`- ⏸ ${a}: ${e.appShift.prayer} ${e.appShift.minutes > 0 ? '+' : ''}${e.appShift.minutes} min — ${e.appShift.why}`] : []),
  ];
});
if (asideLines.length) lines.push('', '## Set aside, with reasons', '', '⚠️ marks an open question.', '', ...asideLines);
const sample = results.flatMap(r => r.mismatches).slice(0, 40);
if (sample.length) {
  lines.push('', '## First differences', '', '| Authority | Place | Date | Asr | Prayer | App | mihrab-methods |', '|---|---|---|---|---|---|---|');
  for (const m of sample) lines.push(`| ${m.authority} | ${m.place} | ${m.date} | ${m.asr} | ${m.prayer} | ${m.app} | ${m.methods} |`);
}
const sum = Object.values(total).reduce((s, t) => s + t.times, 0);
lines.push('', bad.length || unchecked.length ? `**${bad.length + unchecked.length} authorit${bad.length + unchecked.length === 1 ? 'y fails' : 'ies fail'}.**` : `**All ${Object.keys(total).length} authorities agree: ${sum} times, 0 differ.**`);
fs.writeFileSync(path.join(OUT, 'summary.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
// Nothing checked is not a pass (a library that did not load, a list that came out empty).
if (!Object.keys(total).length) console.log('**Nothing was checked.**');
process.exit(bad.length || unchecked.length || !Object.keys(total).length ? 1 : 0);

/**
 * THE LIBRARY'S SIDE: what MihrabHQ/mihrab-methods says each place's day is.
 *
 * For every authority the app computes on the phone, every place mihrab-methods lists and every day of
 * its certified span (the newest MAX_DAYS), the times `timesFor` gives — the library's, certified
 * against the authority's own tables in the private repository — with each Asr the app offers. One file
 * per authority (OUT/<authority>.json) for `app.check.ts` to set the app's own answer beside.
 *
 *   METHODS_DIR=../mihrab-methods OUT=/tmp/avm npx tsx tools/app-vs-methods/expected.ts [authority…]
 */
import fs from 'node:fs';
import path from 'node:path';
import { AUTHORITIES } from './authorities';

const METHODS = path.resolve(process.env.METHODS_DIR ?? '../mihrab-methods');
const OUT = path.resolve(process.env.OUT ?? '/tmp/avm');
const MAX_DAYS = Number(process.env.MAX_DAYS ?? 1100);

type Lib = {
  placesOf: (a: string) => readonly { id: string; key: string; name: string; lat: number; lon: number; tz: string }[];
  timesFor: (p: unknown, date: string, opts?: { asr?: 'printed' | 'shafii' | 'hanafi' }) => {
    times: Record<string, { printed: string }> | null;
  };
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

async function main() {
  const lib = (await import(path.join(METHODS, 'src/index.ts'))) as Lib;
  const cert = JSON.parse(fs.readFileSync(path.join(METHODS, 'certification.json'), 'utf8')) as Record<
    string,
    { certified: boolean; checks: { from: string; to: string }[] }
  >;
  fs.mkdirSync(OUT, { recursive: true });
  const waitingFile = path.join(OUT, 'waiting.json');
  const waiting = (fs.existsSync(waitingFile) ? JSON.parse(fs.readFileSync(waitingFile, 'utf8')) : {}) as Record<string, string>;
  const only = process.argv.slice(2);
  for (const a of AUTHORITIES.filter(x => !only.length || only.includes(x.authority))) {
    const c = cert[a.authority];
    if (waiting[a.authority]) {
      console.log(`${a.authority}: set aside — ${waiting[a.authority]}`);
      continue;
    }
    if (!c?.certified) {
      console.log(`${a.authority}: not certified, skipped`);
      continue;
    }
    const from = c.checks.map(k => k.from).sort()[0];
    const to = c.checks.map(k => k.to).sort().at(-1)!;
    const days: string[] = [];
    for (let d = new Date(`${from}T00:00:00Z`); iso(d) <= to; d = new Date(d.getTime() + 86_400_000)) days.push(iso(d));
    const aside = (d: string) => a.daysAside?.some(x => d >= x.from && d <= x.to);
    const span = days.slice(-MAX_DAYS).filter(d => !aside(d));
    const places: Record<string, { name: string; lat: number; lon: number; tz: string; days: Record<string, Record<string, string>> }> = {};
    let n = 0;
    for (const p of lib.placesOf(a.authority)) {
      if (a.leftOut?.[p.key]) continue;
      const out: Record<string, Record<string, string>> = {};
      for (const date of span) {
        const byAsr: Record<string, string> = {};
        for (const asr of a.asrs) {
          const t = lib.timesFor(p, date, { asr }).times;
          if (!t) continue;
          byAsr[asr] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(k => t[k].printed).join(' ');
          n++;
        }
        if (Object.keys(byAsr).length) out[date] = byAsr;
      }
      places[p.key] = { name: p.name, lat: p.lat, lon: p.lon, tz: a.phoneZone ?? p.tz, days: out };
    }
    fs.writeFileSync(path.join(OUT, `${a.authority}.json`), JSON.stringify({ authority: a.authority, provider: a.provider, notCoveredOk: a.notCoveredOk ?? {}, appShift: a.appShift ?? null, leftOut: a.leftOut ?? {}, daysAside: a.daysAside ?? [], from: span[0], to: span.at(-1), places }));
    console.log(`${a.authority}: ${Object.keys(places).length} places, ${span[0]} → ${span.at(-1)}, ${n} days`);
  }
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});

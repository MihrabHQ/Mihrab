#!/usr/bin/env node
/**
 * Whether the provider matrix's expected instants moved only where the
 * renewed correction lists moved them (.github/workflows/methods-sync.yml).
 *
 *   node scripts/methods-sync-explain.ts <old-golden> <new-golden> <old-lists-dir> <new-lists-dir>
 *
 * A sync with no revision moved changes nothing but the lists and places,
 * and mihrab-methods certified every list at 0 times off its authority's
 * table. So a pinned instant can move only by a minute, on a date some
 * renewed list changed. When every move is of that kind, the job can rewrite
 * the golden instants and say why; anything else (a key added or gone, more
 * than a minute, a date no list changed) is for a person to read. Prints
 * JSON: { explained, moves: [{ key, minutes }], unexplained: [why] }.
 * December 2026: Indonesia's renewal moved seven Jakarta times, and the PR
 * sat failing until a person found exactly this.
 */
import fs from 'fs';
import path from 'path';

/** The dates on which a list's entries differ between two versions of it. */
function changedDates(before: any, after: any) {
  const entries = (list: { points: any }) => {
    const out = new Set<any>();
    for (const [p, es] of Object.entries<any>(list?.points ?? {})) for (const e of es) out.add(`${p} ${e}`);
    return out;
  };
  const a: any = entries(before), b: any = entries(after);
  const dates = new Set<any>();
  for (const e of a) if (!b.has(e)) dates.add(e.split(' ')[1]);
  for (const e of b) if (!a.has(e)) dates.add(e.split(' ')[1]);
  return dates;
}

/** The verdict, from the two golden files and the lists' changed dates — pure. */
function explain(oldGolden: { [x: string]: any; }, newGolden: { [x: string]: any; }, dates: Set<unknown>) {
  const moves = [];
  const unexplained = [];
  const keys = new Set([...Object.keys(oldGolden), ...Object.keys(newGolden)]);
  for (const key of [...keys].sort()) {
    const a = oldGolden[key], b = newGolden[key];
    if (!a || !b) { unexplained.push(`${key}: ${a ? 'gone' : 'new'}`); continue; }
    if (a.join() === b.join()) continue;
    const minutes = b.map((t: number, i: string | number) => (t - a[i]) / 60_000);
    moves.push({ key, minutes });
    const date = key.split('|').at(-1);
    if (minutes.some((m: any) => !Number.isInteger(m) || Math.abs(m) > 1)) unexplained.push(`${key}: moved ${JSON.stringify(minutes)} min, more than a minute`);
    else if (!dates.has(date)) unexplained.push(`${key}: moved on ${date}, a date no renewed list changed`);
  }
  return { explained: moves.length > 0 && unexplained.length === 0, moves, unexplained };
}

function main([oldGolden, newGolden, oldDir, newDir]: any) {
  const read: any = (f: fs.PathOrFileDescriptor) => JSON.parse(fs.readFileSync(f, 'utf8'));
  const dates = new Set<any>();
  for (const f of fs.readdirSync(newDir).filter(n => /Corrections\.json$/.test(n))) {
    const before = fs.existsSync(path.join(oldDir, f)) ? read(path.join(oldDir, f)) : null;
    for (const d of changedDates(before, read(path.join(newDir, f)))) dates.add(d);
  }
  process.stdout.write(JSON.stringify(explain(read(oldGolden), read(newGolden), dates), null, 1) + '\n');
}

export { changedDates, explain };
if (process.argv[1] === import.meta.filename) main(process.argv.slice(2));

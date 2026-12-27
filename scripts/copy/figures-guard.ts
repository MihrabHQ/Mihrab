#!/usr/bin/env node
/**
 * Is a change to the accuracy figures one that may go out by itself?
 *
 * The figures the site, the README and the store listings quote come from
 * mihrab-methods' certification record (data/methods/certification.json).
 * A change that leaves every claim at least as true as before — every
 * authority still certified, still no time off, no authority, place, check
 * or dated span lost, only generated files touched — merges once CI is
 * green (bot-merge.yml). Anything else waits for a person, with the reasons
 * named here.
 *
 *   node scripts/copy/figures-guard.ts <before.json> <after.json> [changed-files.txt]
 *
 * Prints one reason per line when the change must wait. Exit 0: no worse.
 * Exit 1: wait for a person. Exit 2: could not tell (a file missing or not
 * JSON) — which also waits.
 */
import fs from 'fs';

/** The files a sync and the two generators write. Anything else (the copy of
 * scripts/figures.mjs included, which changes how the figures are computed)
 * is for a person to read. */
const GENERATED = [
  /^data\/methods\/certification\.json$/,
  /^README\.md$/,
  /^docs\/.+\.(html|txt|xml)$/,
  /^fastlane\/metadata\/.+\.txt$/,
  /^branding\/store\/[^/]+\.csv$/,
];

function reasons(before: { [x: string]: any; }, after: { [s: string]: unknown; } | ArrayLike<unknown>, changedFiles = []) {
  const out: any = [];
  for (const f of changedFiles) {
    if (!GENERATED.some(re => re.test(f))) out.push(`${f}: not a generated figures file`);
  }
  for (const id of Object.keys(before)) {
    if (!(id in after)) out.push(`${id}: no longer in the record`);
  }
  for (const [id, a] of Object.entries<any>(after)) {
    const b = before[id];
    if (a.certified !== true) out.push(`${id}: not certified`);
    const checks: any = Array.isArray(a.checks) ? a.checks : [];
    for (const c of checks) {
      if (c.off !== 0) out.push(`${id}: ${c.off} times off in "${c.tables}"`);
    }
    if (!b) {
      out.push(`${id}: new in the record`);
      continue;
    }
    if ((a.revision ?? 0) < (b.revision ?? 0)) out.push(`${id}: revision ${b.revision} → ${a.revision}`);
    if ((a.places ?? 0) < (b.places ?? 0)) out.push(`${id}: places ${b.places} → ${a.places}`);
    const before_ = Array.isArray(b.checks) ? b.checks : [];
    if (checks.length < before_.length) out.push(`${id}: checks ${before_.length} → ${checks.length}`);
    for (const old of before_) {
      const now = checks.find((c: any) => c.tables === old.tables);
      if (!now) {
        out.push(`${id}: the check "${old.tables}" is gone`);
        continue;
      }
      if ((now.places ?? 0) < (old.places ?? 0)) out.push(`${id}: "${old.tables}" places ${old.places} → ${now.places}`);
      if (old.from && now.from && now.from > old.from) out.push(`${id}: "${old.tables}" starts later (${old.from} → ${now.from})`);
      if (old.to && now.to && now.to < old.to) out.push(`${id}: "${old.tables}" ends sooner (${old.to} → ${now.to})`);
    }
    const bc = b.corrections;
    const ac: any = a.corrections;
    if (bc && !ac) out.push(`${id}: its correction list is gone`);
    if (bc && ac) {
      if (bc.from && ac.from && ac.from > bc.from) out.push(`${id}: its list starts later (${bc.from} → ${ac.from})`);
      // null means a table printed again every year: certified with no end
      if (bc.to === null && ac.to !== null) out.push(`${id}: its list now ends (${ac.to})`);
      if (bc.to && ac.to && ac.to < bc.to) out.push(`${id}: its list ends sooner (${bc.to} → ${ac.to})`);
    }
  }
  return out;
}

export { reasons, GENERATED };

if (process.argv[1] === import.meta.filename) {
  const [beforePath, afterPath, filesPath] = process.argv.slice(2);
  try {
    const before = JSON.parse(fs.readFileSync(beforePath, 'utf-8'));
    const after = JSON.parse(fs.readFileSync(afterPath, 'utf-8'));
    const files: any = filesPath
      ? fs.readFileSync(filesPath, 'utf-8').split('\n').map(s => s.trim()).filter(Boolean)
      : [];
    const r = reasons(before, after, files);
    for (const line of r) console.log(line);
    process.exit(r.length ? 1 : 0);
  } catch (e: any) {
    console.log(`could not compare the records: ${e.message}`);
    process.exit(2);
  }
}

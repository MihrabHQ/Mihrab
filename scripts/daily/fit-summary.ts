#!/usr/bin/env node
/**
 * The fit sweep's reports → docs/quran/daily-fit.md (docs/daily-cards-plan.md
 * §12.6 step 11, §12.12).
 *
 *   node scripts/daily/fit-summary.ts <card-fit-lang.json> [<card-fit-riwayah.json> …]
 *
 * The reports come from `src/dev/CardFitSweep.tsx` on a device. This counts
 * what each pass came to — one card, pages, tafsir too long, too long — by
 * format and by language or riwāyah, and lists every case that did not fit,
 * since a pick that fails goes back to Hassan (§4.3).
 */
import fs from 'fs';
import path from 'path';

const OUT = path.join(import.meta.dirname, '..', '..', 'docs', 'quran', 'daily-fit.md');
const RESULTS = ['one', 'pages', 'tafsirTooLong', 'tooLong', 'noTafsir', 'error'];

function table(rows: any[], key: string) {
  const groups = new Map();
  for (const r of rows) {
    const k = `${r[key]}`;
    if (!groups.has(k)) groups.set(k, Object.fromEntries(RESULTS.map(x => [x, 0])));
    groups.get(k)[r.result] = (groups.get(k)[r.result] ?? 0) + 1;
  }
  const used = RESULTS.filter(x => [...groups.values()].some(g => g[x]));
  const lines = [`| ${key} | ${used.join(' | ')} |`, `|---|${used.map(() => '---:').join('|')}|`];
  for (const [k, g] of groups) lines.push(`| ${k} | ${used.map(x => g[x] || '').join(' | ')} |`);
  return lines.join('\n');
}

function main(files: string | any[]) {
  if (!files.length) {
    console.error('usage: fit-summary.ts <report.json> …');
    process.exit(2);
  }
  const parts = [
    '# The ayah of the day — fit on a device',
    '',
    'Written by `scripts/daily/fit-summary.ts` from the reports of the dev-only fit',
    'sweep (`src/dev/CardFitSweep.tsx`, docs/daily-cards-plan.md §12.6 step 11).',
    'Each case is laid out the way the editor lays it out, at the export size,',
    'in the real fonts. **one**: the card fits on one page; **pages**: the',
    'tafsir runs onto pages; **tafsirTooLong**: the card is offered without the',
    "tafsir; **tooLong**: the Arabic and translation alone do not fit (goes back",
    'to Hassan); **noTafsir**: the edition has no commentary for these ayat.',
    '',
  ];
  for (const f of files) {
    const r = JSON.parse(fs.readFileSync(f, 'utf8'));
    // A case measured twice (the sweep resumed after a reload) counts once: the last.
    const byCase = new Map();
    for (const x of r.rows) byCase.set(`${x.s}:${x.from}-${x.to}|${x.lang}|${x.riwayah}|${x.format}|${x.tafsir ? 't' : ''}`, x);
    const rows = [...byCase.values()];
    const px = rows.filter(x => x.arabicPx).map(x => x.arabicPx);
    parts.push(`## Pass: ${r.pass}${r.done ? '' : ' (incomplete)'}`, '');
    parts.push(`${rows.length} cases of ${r.total}. Arabic type ${Math.min(...px)}–${Math.max(...px)} px at 1080 wide.`, '');
    parts.push(table(rows, 'format'), '');
    const by = r.pass === 'riwayah' ? 'riwayah' : 'lang';
    parts.push(table(rows, by), '');
    const bad = rows.filter(x => x.result === 'tooLong' || x.result === 'error');
    parts.push(bad.length ? '**Did not fit, or failed:**' : 'Every case fit or paged.', '');
    for (const x of bad.slice(0, 200)) {
      parts.push(`- ${x.s}:${x.from}${x.to !== x.from ? `–${x.to}` : ''} · ${x.lang} · ${x.riwayah} · ${x.format}${x.tafsir ? ' · tafsir' : ''} → ${x.result}${x.error ? ` (${x.error})` : ''}`);
    }
    if (bad.length > 200) parts.push(`- … and ${bad.length - 200} more`);
    parts.push('');
  }
  fs.writeFileSync(OUT, `${parts.join('\n').trimEnd()}\n`);
  console.log(`→ ${path.relative(process.cwd(), OUT)}`);
}

main(process.argv.slice(2));

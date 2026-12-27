#!/usr/bin/env node
/**
 * Write the Play Console listing import from the same files F-Droid reads.
 *
 *   node scripts/store-listing-csv.ts          # write the CSV
 *   node scripts/store-listing-csv.ts --check  # exit 1 if it is out of date
 *
 * ── WHY ───────────────────────────────────────────────────────────────
 *
 * Play and F-Droid showed two different apps. F-Droid builds its listing
 * from `fastlane/metadata/android/<locale>/`; Play was filled in by
 * importing `branding/store/mihrab-play-store-listing.csv`, which had been
 * written separately and drifted — "The Muslim Companion" on Play, "Prayer
 * Times & Quran" on F-Droid, and a different short description in every
 * language. Now the fastlane files are the one source (written from
 * branding/IDENTITY.md), and the CSV is generated from them.
 *
 * The format is what the Console exports and accepts back: every field
 * quoted, CRLF between rows, newlines inside a field left as they are.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(import.meta.dirname, '..');
const STORE = path.join(ROOT, 'fastlane', 'metadata', 'android');
const OUT = path.join(ROOT, 'branding', 'store', 'mihrab-play-store-listing.csv');

/** Play's language column, in the order the Console lists them. */
const LANGUAGES = [
  ['en-US', 'English (United States)'],
  ['ar', 'Arabic'],
  ['bn-BD', 'Bengali'],
  ['de-DE', 'German'],
  ['es-ES', 'Spanish'],
  ['fr-FR', 'French'],
  ['hi-IN', 'Hindi'],
  ['id', 'Indonesian'],
  ['ru-RU', 'Russian'],
  ['sv-SE', 'Swedish'],
  ['tr-TR', 'Turkish'],
  ['ur', 'Urdu'],
  ['zh-CN', 'Chinese (Simplified)'],
];

const read = (dir: string, f: string) =>
  fs.readFileSync(path.join(STORE, dir, `${f}.txt`), 'utf8').trim();
const quote = (s: string) => `"${s.replace(/"/g, '""')}"`;

function render() {
  const rows = [
    ['Language code', 'Language', 'App name', 'Short description', 'Full description'],
    ...LANGUAGES.map(([code, name]) => [
      code,
      name,
      read(code, 'title'),
      read(code, 'short_description'),
      read(code, 'full_description'),
    ]),
  ];
  return rows.map(r => r.map(quote).join(',')).join('\r\n') + '\r\n';
}

export { render, LANGUAGES, OUT };

if (process.argv[1] === import.meta.filename) {
  const text = render();
  if (process.argv.includes('--check')) {
    const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (current !== text) {
      console.error('branding/store/mihrab-play-store-listing.csv is out of date — run node scripts/store-listing-csv.ts');
      process.exit(1);
    }
  } else {
    fs.writeFileSync(OUT, text);
    console.log(`wrote ${path.relative(ROOT, OUT)} (${LANGUAGES.length} languages)`);
  }
}

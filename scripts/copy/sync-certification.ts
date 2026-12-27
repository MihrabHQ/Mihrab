#!/usr/bin/env node
/**
 * Brings mihrab-methods' record and its figure rules into this repository:
 *
 *   data/methods/certification.json  ← <source>/certification.json
 *   scripts/copy/figures.mjs          ← <source>/scripts/figures.mjs
 *
 * so the site and the store listings quote the same numbers, computed the
 * same way, as the library's README. The build never fetches: both copies
 * are committed, and a change to either shows up in review beside the copy
 * it changes.
 *
 *   node scripts/copy/sync-certification.ts ../mihrab-methods
 *   node scripts/copy/sync-certification.ts https://raw.githubusercontent.com/MihrabHQ/mihrab-methods/main
 *
 * Then: node scripts/build-site.ts && node scripts/build-copy.ts
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(import.meta.dirname, '..', '..');
const CERT = path.join(ROOT, 'data', 'methods', 'certification.json');
const FIGURES = path.join(import.meta.dirname, 'figures.mjs');

async function read(source: string, rel: string) {
  if (/^https:\/\//.test(source)) {
    const res = await fetch(`${source.replace(/\/+$/, '')}/${rel}`);
    if (!res.ok) throw new Error(`${rel}: HTTP ${res.status}`);
    return res.text();
  }
  return fs.readFileSync(path.join(source, rel), 'utf-8');
}

/** figures.mjs as it is, under a line that says where it came from. */
function copied(mjs: string) {
  if (!/^export function figures\(/m.test(mjs)) throw new Error('figures.mjs exports no figures()');
  return (
    '/*\n' +
    " * GENERATED from mihrab-methods' scripts/figures.mjs by\n" +
    ' * scripts/copy/sync-certification.ts — do not edit here; change it there\n' +
    ' * and sync, so the app quotes figures exactly as the library computes them.\n' +
    ' */\n' +
    mjs
  );
}

async function main() {
  const source = process.argv[2];
  if (!source) {
    console.error('usage: node scripts/copy/sync-certification.ts <mihrab-methods checkout, or its raw base URL>');
    process.exit(2);
  }
  const cert = JSON.parse(await read(source, 'certification.json'));
  fs.writeFileSync(FIGURES, copied(await read(source, 'scripts/figures.mjs')));
  // A record the generators cannot quote from is refused before it lands.
  const { figures } = await import('./figures.mjs');
  const { total } = figures(cert);
  fs.mkdirSync(path.dirname(CERT), { recursive: true });
  fs.writeFileSync(CERT, `${JSON.stringify(cert, null, 2)}\n`);
  console.log(`✓ synced — ${total.certified}/${total.authorities} certified, ${total.off} of ${total.times} off, checked ${total.checkedAt}`);
}

main().catch(e => {
  console.error(e.message);
  process.exit(1);
});

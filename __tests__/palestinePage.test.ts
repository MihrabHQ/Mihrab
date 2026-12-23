/**
 * /palestine/ and its twelve translations: every banner leads to the page in
 * its own language, the ways to help are on each, and what is claimed says
 * where it comes from. The page is the
 * project's own (scripts/site/palestine.js); it replaced a link to someone
 * else's list, which could change or vanish without anyone here knowing.
 */
import { readFileSync } from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf-8');
type Words = { list: string[][]; timeline: string[][]; orgs: string[][]; nums: string[][]; review?: string };
const { SOURCES, words, REPO } = require('../scripts/site/palestine') as {
  SOURCES: [string, string, Record<string, string>][];
  words: Record<string, Words>;
  REPO: string;
};
const site: Record<string, { name: string; dir: string }> = JSON.parse(read('scripts/site/strings.json'));
const langs = Object.keys(site);
const at = (code: string) => (code === 'en' ? '/palestine/' : `/${code}/palestine/`);
const pages = langs.map((code): [string, string] => [code, read(`docs${at(code)}index.html`)]);

it('is where every page of the site, and the README, sends people', () => {
  for (const code of langs) {
    const page = read(code === 'en' ? 'docs/index.html' : `docs/${code}/index.html`);
    const to = /class="solidarity" href="([^"]+)"/.exec(page)?.[1];
    expect(to).toBe(at(code));
  }
  expect(read('README.md')).toContain(`href="${REPO}"`);
  expect(read('README.md')).not.toMatch(/Safouene1/);
});

it.each(pages)('%s: names the four ways to help, each with its link', (_code, page) => {
  const to = Array.from(page.matchAll(/class="pal-btn" href="(https:[^"]+)"/g), m => m[1]);
  expect(to).toHaveLength(4);
  for (const [i, host] of [/donate\.unrwa\.org/, /unicef\.(org|se)/, /msf\.org|lakareutangranser\.se/, /techforpalestine\.org\/learn-more$/].entries()) {
    expect(to[i]).toMatch(host);
  }
});

it.each(pages)('%s: every source listed is used, and in order', (_code, page) => {
  const used = Array.from(page.matchAll(/href="#s(\d+)"/g), m => Number(m[1]));
  expect(Array.from(new Set(used)).sort((a, b) => a - b)).toEqual(SOURCES.map((_, i) => i + 1));
  expect(page).not.toMatch(/\[\[|\*\*/);
});

it('lists no company without the source of the reason', () => {
  for (const w of Object.values(words)) {
    for (const [who, why] of w.list) expect(`${who}: ${why}`).toMatch(/\[\[[\w,]+\]\]$/);
  }
});

it('says the figures that grow as "over", so they stay true', () => {
  for (const [n] of words.en.nums) expect(n).toMatch(/^Over /);
  for (const [n] of words.sv.nums) expect(n).toMatch(/^Över /);
});

/** Everything a page says, with its sources and figures, whatever the shape. */
const lines = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(lines) : [];
const refs = (v: unknown) => lines(v).map(s => (s.match(/\[\[[\w,]+\]\]/g) ?? []).join(''));
const PARTS = ['lead', 'nums', 'now', 'orgs', 'tips', 'timeline', 'land', 'nakbaNums', 'nakba', 'res', 'boy', 'list'];

it.each(langs)('%s: says what the English says: the same parts, the same source on each', code => {
  const w = words[code] as unknown as Record<string, unknown>;
  const en = words.en as unknown as Record<string, unknown>;
  for (const [key, v] of Object.entries(en)) {
    expect(w[key]).toBeDefined();
    expect(lines(w[key]).every(s => s.trim() !== '')).toBe(true);
    if (Array.isArray(v)) expect(w[key]).toHaveLength(v.length);
  }
  for (const part of PARTS) expect([part, refs(w[part])]).toEqual([part, refs(en[part])]);
});

it.each(langs.filter(c => words[c].review))('%s: gives the same figures as the English', code => {
  // 74,000 / 74.000 / 74 000 / ৭৪,০০০ / 7,50,000 / 75万 are one number each.
  const plain = (s: string) =>
    s
      .replace(/\[\[.*?\]\]/g, '')
      .replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
      .replace(/\d{3,}万/g, '') // millions, which the English writes as a word
      .replace(/(\d+)万/g, '$10000')
      .replace(/(\d)[.,\u00a0\u202f ](?=\d{2,3}(?:\D|$)|\d{2},\d{3})/g, '$1');
  const big = (v: unknown) =>
    lines(v).map(s => (plain(s).match(/\d{3,}/g) ?? []).map(Number).sort((a, b) => a - b));
  const w = words[code] as unknown as Record<string, unknown>;
  const en = words.en as unknown as Record<string, unknown>;
  for (const part of ['nums', 'timeline', 'land', 'nakbaNums', 'nakba', 'orgs']) {
    const drop = (v: unknown) => big((v as unknown[]).map(x => (Array.isArray(x) ? x.slice(0, 2 + Number(part === 'land')) : x)));
    expect([part, drop(w[part])]).toEqual([part, drop(en[part])]);
  }
});

it.each(pages)('%s: is in its language, and links to itself in the others', (code, page) => {
  expect(page).toContain(`<html lang="${code}"${site[code].dir === 'rtl' ? ' dir="rtl"' : ''}>`);
  for (const other of langs) {
    expect(page).toContain(`<li><a href="${at(other)}" hreflang="${other}"`);
    expect(page).toContain(`<link rel="alternate" hreflang="${other}" href="https://mihrab.elghamri.se${at(other)}">`);
  }
  expect(page).toContain(`class="pal-home" href="${code === 'en' ? '/' : `/${code}/`}"`);
  expect(page).not.toMatch(/undefined|TODO/);
});

it.each(pages)('%s: keeps the site’s promise: no script, nothing loaded from elsewhere', (_code, page) => {
  expect(page).not.toMatch(/<script|<iframe|\ssrc="https?:/);
});

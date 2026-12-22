/**
 * /palestine/ and /sv/palestine/: every banner leads there, the ways to help
 * are on both, and what is claimed says where it comes from. The page is the
 * project's own (scripts/site/palestine.js); it replaced a link to someone
 * else's list, which could change or vanish without anyone here knowing.
 */
import { readFileSync } from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf-8');
type Words = { list: string[][]; timeline: string[][]; orgs: string[][]; nums: string[][] };
const { SOURCES, words, REPO } = require('../scripts/site/palestine') as {
  SOURCES: [string, string, Record<string, string>][];
  words: Record<string, Words>;
  REPO: string;
};
const langs = Object.keys(JSON.parse(read('scripts/site/strings.json')));
const pages: [string, string][] = [
  ['en', read('docs/palestine/index.html')],
  ['sv', read('docs/sv/palestine/index.html')],
];

it('is where every page of the site, and the README, sends people', () => {
  for (const code of langs) {
    const page = read(code === 'en' ? 'docs/index.html' : `docs/${code}/index.html`);
    const to = /class="solidarity" href="([^"]+)"/.exec(page)?.[1];
    expect(to).toBe(code === 'sv' ? '/sv/palestine/' : '/palestine/');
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

it('has the same parts in both languages', () => {
  for (const part of ['list', 'timeline', 'orgs', 'nums'] as const) {
    expect(words.sv[part]).toHaveLength(words.en[part].length);
  }
});

it.each(pages)('%s: keeps the site’s promise: no script, nothing loaded from elsewhere', (_code, page) => {
  expect(page).not.toMatch(/<script|<iframe|\ssrc="https?:/);
});

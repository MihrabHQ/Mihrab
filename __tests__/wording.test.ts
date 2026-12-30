/**
 * How the app's texts are written: one spelling of an Islamic word, British
 * English, one way of speaking to the reader, and the mistranslations found
 * once and not to come back (docs/short-words.md).
 */
import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const LOCALES = fs.readdirSync(path.join(root, 'src/i18n/locales')).map(f => f.replace('.json', ''));
type Tree = { [key: string]: Tree | string };
const texts = (lang: string) => {
  const out: [string, string][] = [];
  const walk = (o: Tree, at: string) => {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string') out.push([at + k, v]);
      else walk(v, `${at}${k}.`);
    }
  };
  walk(JSON.parse(read(`src/i18n/locales/${lang}.json`)) as Tree, '');
  return out;
};

const SCHOLARLY = /[ʿʾḥṣḍṭẓḤṢḌṬẒ]/;
/** The greeting is a transliteration of the Arabic, as the duas' are. */
const TRANSLITERATED = new Set(['onboarding.salamA11y']);
const AMERICAN = /\b(colou?r)(?=\b)|\b(memoriz|customiz|organiz|recogniz|optimiz)\w*|\b(favorite|gray|center|centered|canceled|catalog|traveling)\b/i;

it.each(LOCALES)('%s: Islamic words are in plain letters', lang => {
  expect(texts(lang).filter(([k, v]) => SCHOLARLY.test(v) && !TRANSLITERATED.has(k))).toEqual([]);
});

const american = (s: string) => {
  const hit = AMERICAN.exec(s.replace(/\{\{\w+\}\}/g, ''));
  return hit != null && hit[0].toLowerCase() !== 'colour';
};
it('English is British, in the app and on the website', () => {
  expect(texts('en').filter(([, v]) => american(v))).toEqual([]);
  const site = (JSON.parse(read('scripts/site/strings.json')) as Record<string, Tree>).en;
  const found: string[] = [];
  const walk = (o: Tree | string) => {
    if (typeof o === 'string') {
      if (american(o) || SCHOLARLY.test(o)) found.push(o);
    } else Object.values(o).forEach(walk);
  };
  walk(site);
  expect(found).toEqual([]);
});

it('German says du', () => {
  // At the head of a sentence "Ihr" is "their". The menu's name is Windows' own.
  const formal = /\bIhnen\b|(?<!^)(?<![.!?:…„“”"–—] )\b(Sie|Ihr(e|en|em|er|es)?)\b/;
  const said = (v: string) => v.replace('Desktop-Apps den Zugriff auf Ihren Standort erlauben', '');
  expect(texts('de').filter(([, v]) => formal.test(said(v)))).toEqual([]);
});

it('ayah and sunnah have one spelling in every language in Latin letters', () => {
  // Not what a reader's own language calls them: French verset, Turkish ayet.
  for (const lang of ['en', 'sv', 'de', 'fr', 'es', 'id']) {
    const two = texts(lang).filter(([, v]) => /\bayas?\b|\bsunna(?!h)/i.test(v.replace(/\{\{.*?\}\}/g, '')));
    expect(two.map(([k, v]) => `${lang} ${k}: ${v}`)).toEqual([]);
  }
});

it('a prayer and a khatmah are called in the texts what they are called in the lists', () => {
  const other: { [lang: string]: RegExp } = {
    en: /\b(zuhr|sahur|tajwid|qadha)\b/i,
    sv: /\b(khatma|kibla\w*|suhur|sahur|zuhr)\b/i,
    de: /\b(fadschr|ischa|khatma|tilawa|tajwid|zuhr)\b/i,
    fr: /\b(isha|khatma|tilawa|zuhr|suhur|doua|maghreb)\b/i,
    es: /\b(fayr|magrib|magreb|khatma|tilawa|zuhr)\b/i,
    id: /\b(maghrib|hijriyah)\b/i,
  };
  for (const [lang, wrong] of Object.entries(other)) {
    const said = texts(lang).filter(([, v]) => wrong.test(v.replace(/\{\{.*?\}\}/g, '')));
    expect(said.map(([k, v]) => `${lang} ${k}: ${v}`)).toEqual([]);
  }
});

it('Urdu, Arabic and the rest count in 0–9', () => {
  for (const lang of LOCALES) {
    expect(texts(lang).filter(([, v]) => /[٠-٩۰-۹০-৯०-९]/.test(v)).map(([k]) => `${lang} ${k}`)).toEqual([]);
  }
});

it('what was mistranslated once is not again', () => {
  const at = (lang: string, key: string) => new Map(texts(lang)).get(key);
  // "Manual" is by hand; not the book.
  expect(at('de', 'settings.manual')).not.toMatch(/Handbuch/);
  // The afternoon prayer is the salah, not a supplication.
  const aboutDuas = /^(nav\.duas|duas\.|duaReminders\.|ramadan\.oddNightDua|sync\.categoryHint\.|hadith\.|find\.(placeholder|duas)$|onboarding\.ready\.dhikr$)/;
  expect(texts('zh').filter(([k, v]) => v.includes('祈祷') && !aboutDuas.test(k)).map(([k]) => k)).toEqual([]);
});

it('the short words explained to translators are the ones in the app', () => {
  const en = new Map(texts('en'));
  const rows = [...read('docs/short-words.md').matchAll(/^\| `([^`]+)` \| (.+?) \| /gm)];
  expect(rows.length).toBeGreaterThan(30);
  for (const [, key, word] of rows) expect(`${key}: ${en.get(key!)}`).toBe(`${key}: ${word}`);
});

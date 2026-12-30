/**
 * src/screens/find/findWords.json: what the things "Find in Mihrab" lists are
 * called, and what is said of them, in every language of the app — so that
 * somebody can look for them in Swedish with the app in English, without the
 * app reading thirteen files of translations for it. Folded for matching
 * (`foldForFind`): nothing here is shown.
 *
 *   node scripts/build-find-words.ts           writes it
 *   node scripts/build-find-words.ts --check   fails when it is not what the locales say
 *
 * Run after changing a text that Find lists (`__tests__/findWords.test.ts`
 * says when it is needed).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { foldForFind } from '../src/utils/foldForSearch.ts';

const ROOT = join(import.meta.dirname, '..');
const LOCALES = join(ROOT, 'src/i18n/locales');
const OUT = join(ROOT, 'src/screens/find/findWords.json');
/** The files whose quoted keys are what Find lists. */
const NAMED_IN = ['src/screens/find/findIndex.ts', 'src/screens/settings/subpages.tsx'];

type Tree = { [key: string]: string | Tree };
const read = (lang: string) => JSON.parse(readFileSync(join(LOCALES, `${lang}.json`), 'utf8')) as Tree;
const at = (tree: Tree, key: string): string | null => {
  let v: string | Tree | undefined = tree;
  for (const k of key.split('.')) v = typeof v === 'object' ? v[k] : undefined;
  return typeof v === 'string' ? v : null;
};

const en = read('en');
const keys = new Set<string>();
for (const file of NAMED_IN) for (const m of readFileSync(join(ROOT, file), 'utf8').matchAll(/'([a-zA-Z]+(?:\.[\w-]+)+)'/g)) if (m[1] && at(en, m[1])) keys.add(m[1]);
/** The duas, their groups, and the hadith topics and sets: named by their ids. */
const under = (key: string, keep: (rest: string) => boolean) => {
  const walk = (node: string | Tree | undefined, path: string[]) => {
    if (typeof node === 'string') {
      if (keep(path.join('.'))) keys.add([key, ...path].join('.'));
    } else for (const [k, v] of Object.entries(node ?? {})) walk(v, [...path, k]);
  };
  walk(key.split('.').reduce<string | Tree | undefined>((o, k) => (typeof o === 'object' ? o[k] : undefined), en), []);
};
under('duas', rest => /^cat\.\w+$|^\w+\.title$/.test(rest));
under('hadith.hub', () => true);
under('hadith.set', rest => /\.(title|blurb)$/.test(rest));
under('hadith.comp', rest => /\.title$/.test(rest));

const langs = readdirSync(LOCALES).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort();
/** Each key once, and beside it every language's texts in the same order ('' where one has none). */
const named = [...keys].sort();
const words = {
  keys: named,
  said: Object.fromEntries(langs.map(lang => { const tree = read(lang); return [lang, named.map(k => foldForFind(at(tree, k) ?? ''))]; })),
};
const text = `${JSON.stringify(words)}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(OUT, 'utf8') !== text) {
    console.error('src/screens/find/findWords.json is not what the locales say: run `node scripts/build-find-words.ts`.');
    process.exit(1);
  }
} else {
  writeFileSync(OUT, text);
  console.log(`${keys.size} texts in ${langs.length} languages, ${Math.round(Buffer.byteLength(text) / 1024)} kB`);
}

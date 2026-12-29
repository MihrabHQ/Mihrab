/**
 * The checks that tap through the built app (.maestro, desktop/scripts) run at
 * night and before a release, so a button renamed by day was found missing the
 * next morning, by a red run. What they look for is looked for here first: a
 * name (`testID`) in the code, a text in the language's own file.
 *
 * It does not say that the button is on the page the check is on by then; that
 * takes the app (`npm run e2e`, `npm run pages-check`).
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');

function sources(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e => {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) return e.name === 'locales' || e.name === 'data' ? [] : sources(p);
    return /\.tsx?$/.test(e.name) ? [read(p)] : [];
  });
}
const code = sources('src').join('\n');

const texts = (lang: string) => {
  const out = new Set<string>();
  (function walk(v: unknown) {
    if (typeof v === 'string') out.add(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  })(JSON.parse(read('src/i18n/locales', `${lang}.json`)));
  return out;
};

/** `a-(b|c)` is a-b and a-c. */
const either = (s: string): string[] => {
  const m = /^(.*?)\(([^()]*)\)(.*)$/.exec(s);
  return m ? m[2]!.split('|').flatMap(x => either(m[1]! + x + m[3]!)) : [s];
};
/** Written out in the code, or made there: `surah-${n}`. */
const named = (id: string) => {
  if (new RegExp(`['"\`]${id.replace(/\.\*$/, '')}['"\`$]`).test(code)) return true;
  const stem = id.slice(0, id.lastIndexOf('-') + 1);
  return stem !== '' && code.includes(`\`${stem}\${`);
};

const FLOWS = ['flows', 'parts'].flatMap(d => fs.readdirSync(path.join(ROOT, '.maestro', d)).map(f => `.maestro/${d}/${f}`));
const SCRIPTS = ['sync-pair', 'backup-roundtrip', 'web-check', 'web-card'].map(n => `desktop/scripts/${n}.ts`);
/** Not the app's words: a town typed in, a shape, a language's own name, a program's. */
const NOT_OURS = /^(Stockholm|9:16|العربية)$/;

describe('what the checks tap is in the app', () => {
  it.each(FLOWS)('%s', file => {
    const yaml = read(file).replace(/^\s*#.*$/gm, '');
    const ids = [...yaml.matchAll(/\bid: "?([^"\n]+)"?/g)].map(m => m[1]!.trim());
    expect(ids.flatMap(either).filter(id => !named(id))).toEqual([]);
    const words = texts(file.includes('arabic') ? 'ar' : 'en');
    const said = [...yaml.matchAll(/(?:tapOn|assertVisible|visible|element): "([^"]+)"/g)].map(m => m[1]!);
    // One with a pattern in it, or put together of two, is left to the flow.
    expect(said.filter(t => !/[[\]*+|\\]| — /.test(t) && !NOT_OURS.test(t) && !words.has(t))).toEqual([]);
  });

  it.each(SCRIPTS)('%s', file => {
    const script = read(file).replace(/^\s*(\/\/|\*).*$/gm, '');
    const words = texts('en');
    const asked = [
      ...[...script.matchAll(/(?:click|getByText)\(\s*\/\^([^/\n]+)\$\//g)].map(m => m[1]!),
      ...[...script.matchAll(/getByText\('([^'\n]+)'/g)].map(m => m[1]!),
    ];
    expect(asked.length).toBeGreaterThan(0);
    // Of several names for a button, one is enough: an older name stays harmless.
    const missing = asked.filter(a => !/[[\]*+\\]/.test(a) && !NOT_OURS.test(a) && !either(a).some(t => words.has(t)));
    expect(missing).toEqual([]);
    const ids = [...script.matchAll(/getByTestId\((?:'([^']+)'|\/\^([^/\n]+)\$\/)\)/g)].map(m => m[1] ?? m[2]!);
    expect(ids.flatMap(either).filter(id => !named(id))).toEqual([]);
  });
});

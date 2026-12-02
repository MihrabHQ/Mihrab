/**
 * Mihrab Web carries the Hadith packs instead of offering a download
 * (`desktop/scripts/build-web.js`, `src/hadith/packs.ts`'s header).
 *
 * - What the site carries covers everything the Hadith tab asks for, in
 *   each of the thirteen languages a browser is offered: the first
 *   download, every set, every topic tile, every book, every compilation's
 *   books — so no page in a browser ever shows a download.
 * - It carries nothing else: no other language, no Library book.
 * - The browser reads them as a phone does: no session-only memory path,
 *   and the web gets the whole Hadith tab — all seven books, "Agreed upon",
 *   the compilations — where it used to get two books and no compilations.
 */
import fs from 'fs';
import path from 'path';

jest.mock('../src/config/webApp', () => ({ IS_WEB_APP: true }));

const { hadithPacks, APP_LANGS } = require('../desktop/scripts/build-web.js') as {
  hadithPacks: (m: unknown, langs?: readonly string[]) => Array<[string, { bytes: number; sha256: string }]>;
  APP_LANGS: string[];
};
import {
  AGREED_OFFERED,
  BOOKS,
  COMPILATIONS,
  HADITH_HUBS,
  HADITH_LANGS,
  HADITH_LANGUAGES,
  HADITH_SETS,
  bookKey,
  compilationBooks,
  libraryPacks,
  packsForSet,
  packsForTopics,
} from '../src/hadith/catalog';
import { ALL_BOOKS } from '../src/hadith/bookGrades';
import RAW_LANGUAGES from '../src/hadith/hadithLanguages.json';

const entry = { bytes: 1, sha256: 'a'.repeat(64) };
/** A manifest shaped like the release's: every book, every HadeethEnc language, the Library. */
const manifest = {
  v: 1,
  books: Object.fromEntries(ALL_BOOKS.map(b => [b, entry])),
  nawawi: entry,
  henc: { all: { langs: Object.fromEntries((RAW_LANGUAGES as Array<{ code: string }>).map(l => [l.code, entry])) } },
  categories: Object.fromEntries((RAW_LANGUAGES as Array<{ code: string }>).map(l => [l.code, entry])),
  library: { 'some-book': entry },
};
const carried = new Set(hadithPacks(manifest).map(([k]) => k));

describe('what Mihrab Web carries', () => {
  it("is in the app's own languages: the thirteen a browser is offered", () => {
    expect(APP_LANGS).toEqual([...HADITH_LANGS].sort());
    expect(HADITH_LANGUAGES.map(l => l.code).sort()).toEqual([...HADITH_LANGS].sort());
  });

  it('covers every pack the Hadith tab asks for, in each of them', () => {
    for (const lang of HADITH_LANGS) {
      const wanted = new Set<string>([
        ...libraryPacks(lang),
        ...HADITH_SETS.flatMap(set => packsForSet(set, lang)),
        ...HADITH_HUBS.flatMap(hub => packsForTopics((hub as { topics?: string[] }).topics ?? [], lang)),
        ...BOOKS.map(bookKey),
        ...COMPILATIONS.flatMap(c => compilationBooks(c).map(bookKey)),
      ]);
      const missing = [...wanted].filter(k => !carried.has(k));
      expect({ lang, missing }).toEqual({ lang, missing: [] });
    }
  });

  it('carries nothing else: no other language, no Library book', () => {
    for (const key of carried) {
      const [kind, a, b] = key.split('/');
      if (kind === 'henc') expect(HADITH_LANGS).toContain(b);
      else if (kind === 'categories') expect(HADITH_LANGS).toContain(a);
      else expect(['books', 'nawawi']).toContain(kind);
    }
    expect([...carried].some(k => k.startsWith('library/'))).toBe(false);
    // 7 books + an-Nawawi + a tree and a HadeethEnc pack in each language.
    expect(carried.size).toBe(ALL_BOOKS.length + 1 + 2 * HADITH_LANGS.length);
  });

  it('puts them where the app keeps them, under the names the app downloads them by', () => {
    const script = fs.readFileSync(path.join(__dirname, '../desktop/scripts/build-web.js'), 'utf8');
    expect(script).toContain("path.join('hadith', 'v1', `${key}.json`)");
    expect(script).toContain("`${HADITH_MIRROR}/${key.split('/').join('.')}.json`");
    expect(script).toContain("if (sha256(body) !== entry.sha256) throw new Error(`hadith ${key}: not the file the manifest names`);");
    expect(script).toContain("const h = await hadith(path.join(FILES, 'Documents'));");
  });
});

describe('a browser reads them as a phone does', () => {
  it('gets the whole tab: the seven books, "Agreed upon" and the compilations', () => {
    expect(BOOKS).toEqual(ALL_BOOKS);
    expect(AGREED_OFFERED).toBe(true);
    expect(COMPILATIONS.length).toBeGreaterThan(0);
    // Whole packs, as the site carries them — not cut by set and topic.
    expect(libraryPacks('sv')).toContain('henc/all/sv');
    expect(packsForSet(HADITH_SETS.find(s => !s.book)!, 'sv')).toContain('henc/all/sv');
  });

  it('finds them on the disk the web app has, with no session-only path left', () => {
    const packs = fs.readFileSync(path.join(__dirname, '../src/hadith/packs.ts'), 'utf8');
    expect(packs).not.toMatch(/\bnoDisk\b/);
    expect(packs).not.toMatch(/\bwebHeld\b/);
    // It still never reads our release from a browser (no CORS header there).
    expect(packs).toMatch(/\/\/ A browser cannot read a release asset \(the header\)\.\n\s*if \(IS_WEB_APP\) return null;/);
  });
});

describe('and says nothing about downloading there', () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  const LANGS = ['en', 'sv', 'ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ru', 'tr', 'ur', 'zh'];
  const locale = (l: string) => JSON.parse(read(`src/i18n/locales/${l}.json`));

  it('each web wording is the phone one less what it says of downloads, in every language', () => {
    const pairs: Array<[(j: any) => string, (j: any) => string]> = [
      [j => j.hadith.booksNote, j => j.hadith.booksNoteWeb],
      [j => j.hadith.language.note, j => j.hadith.language.noteWeb],
      [j => j.settings.hadithOfDayHelp, j => j.settings.hadithOfDayHelpWeb],
      [j => j.settings.sectionHadithBlurb, j => j.settings.sectionHadithBlurbWeb],
    ];
    for (const l of LANGS) {
      const j = locale(l);
      for (const [phone, web] of pairs) {
        expect(typeof web(j)).toBe('string');
        expect(web(j).length).toBeGreaterThan(0);
        expect(phone(j).startsWith(web(j))).toBe(true);
        expect(web(j).length).toBeLessThan(phone(j).length);
      }
    }
    const en = locale('en');
    for (const s of [en.hadith.booksNoteWeb, en.hadith.language.noteWeb, en.settings.hadithOfDayHelpWeb, en.settings.sectionHadithBlurbWeb]) {
      expect(s).not.toMatch(/download/i);
    }
  });

  it('the screens use them in a browser, and hide what only a download explains', () => {
    const tab = read('src/screens/HadithScreen.tsx');
    expect(tab).toContain("t(IS_WEB_APP ? 'hadith.booksNoteWeb' : 'hadith.booksNote')");
    expect(tab).toMatch(/s\?\.state === 'ready'\s*\? IS_WEB_APP\s*\? arabicTag \|\| undefined\s*: t\('hadith\.onDevice'\)/);
    expect(tab).toMatch(/\{IS_WEB_APP \? null : \(\s*<Text[^>]*>\{t\('hadith\.searchScope'\)\}<\/Text>/);
    expect(read('src/screens/settings/pages/HadithLanguageSettingsScreen.tsx')).toContain("t(IS_WEB_APP ? 'hadith.language.noteWeb' : 'hadith.language.note')");
    expect(read('src/screens/settings/pages/DailyRemindersSettingsScreen.tsx')).toContain("t(IS_WEB_APP ? 'settings.hadithOfDayHelpWeb' : 'settings.hadithOfDayHelp')");
    expect(read('src/screens/settings/subpages.tsx')).toContain("blurbKey: IS_WEB_APP ? 'settings.sectionHadithBlurbWeb' : 'settings.sectionHadithBlurb',");
    // The Downloads row would open a page Mihrab Web does not have.
    expect(read('src/screens/settings/pages/HadithSettingsScreen.tsx')).toMatch(/\{IS_WEB_APP \? null : \(\s*<SettingsGroup>\s*<SettingsLinkRow\s*title=\{t\('settings\.sectionDownloads'\)\}/);
  });
});

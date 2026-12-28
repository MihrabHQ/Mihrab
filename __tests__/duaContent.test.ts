/**
 * What a dua entry has to carry — and the two categories added for #34.
 *
 * "Religious content must always be attributable" is the rule at the top
 * of src/duas/duas.ts, and a missing `source` is the failure that cannot
 * be seen by looking at the screen: the card renders, the words are
 * right, and nothing says where they came from.
 *
 * The lavatory and garment texts are the first entries added from an
 * outside dataset rather than typed from a note, so this also pins the
 * shape of that import: Arabic, a transliteration, an English rendering
 * of our own, and a citation naming the collection — see
 * docs/data-sources.md for why the English in the mirrors is not usable.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { DUAS, DUA_CATEGORIES, duasByCategory } from '../src/duas/duas';
import { HADITH_DUAS } from '../src/duas/hadithDuas';

const LOCALES = [
  'ar', 'bn', 'de', 'en', 'es', 'fr', 'hi', 'id', 'ru', 'sv', 'tr', 'ur', 'zh',
];
const localeFile = (l: string) =>
  JSON.parse(
    readFileSync(
      path.join(__dirname, '..', 'src', 'i18n', 'locales', `${l}.json`),
      'utf8',
    ),
  );

describe('every dua is attributable', () => {
  it('names a source, always', () => {
    const unsourced = DUAS.filter(d => !d.source || d.source.trim() === '');
    expect(unsourced.map(d => d.id)).toEqual([]);
  });

  it('carries Arabic and a transliteration', () => {
    for (const d of DUAS) {
      expect(d.arabic.trim().length).toBeGreaterThan(0);
      expect(d.transliteration.trim().length).toBeGreaterThan(0);
    }
  });

  it('has a unique id per entry', () => {
    const ids = DUAS.map(d => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('the lavatory and garment categories — #34', () => {
  it('are in the list the screen reads', () => {
    expect(DUA_CATEGORIES).toContain('lavatory');
    expect(DUA_CATEGORIES).toContain('garment');
  });

  it('are not empty, which is what a category in that list promises', () => {
    expect(duasByCategory('lavatory').length).toBeGreaterThanOrEqual(2);
    expect(duasByCategory('garment').length).toBeGreaterThanOrEqual(4);
  });

  it('cite the collection rather than the dataset they were checked against', () => {
    // The Arabic is quotation of hadith; the mirrors that carry it have no
    // licence and nothing to license. Citing one of them instead of the
    // collection would credit the wrong thing.
    for (const d of [...duasByCategory('lavatory'), ...duasByCategory('garment')]) {
      expect(d.source).toMatch(
        /Bukhari|Muslim|Abi Dawud|Tirmidhi|Ibn Majah|Nasa|Baghawi/,
      );
      expect(d.source).not.toMatch(/github|json|hisn_almuslim/i);
    }
  });

  it('is named in every one of the thirteen languages', () => {
    // A category the picker lists and cannot name shows a raw key.
    for (const l of LOCALES) {
      const cat = localeFile(l).duas.cat;
      for (const key of ['lavatory', 'garment']) {
        expect(typeof cat[key]).toBe('string');
        expect(cat[key].length).toBeGreaterThan(0);
      }
    }
  });

  it('gives every new dua a title in every language', () => {
    const ids = [...duasByCategory('lavatory'), ...duasByCategory('garment')].map(
      d => d.id,
    );
    for (const l of LOCALES) {
      const duas = localeFile(l).duas;
      for (const id of ids) {
        expect(duas[id]?.title).toBeTruthy();
      }
    }
  });
});

describe('the Eid takbir comes in both forms', () => {
  it('keeps the short one and adds the full one, sourced and titled everywhere', () => {
    const ids = duasByCategory('eid').map(d => d.id);
    expect(ids.slice(0, 2)).toEqual(['eid_takbir', 'eid_takbir_full']);
    const full = DUAS.find(d => d.id === 'eid_takbir_full')!;
    expect(full.arabic).toContain('ٱللَّٰهُ أَكْبَرُ كَبِيرًا');
    expect(full.arabic).toContain('وَهَزَمَ ٱلْأَحْزَابَ وَحْدَهُ');
    expect(full.source).toMatch(/al-Umm/);
    for (const l of LOCALES) expect(localeFile(l).duas.eid_takbir_full?.title).toBeTruthy();
  });

  it('the journey dua is Sahih Muslim 1342 whole: three takbirs, the verses, then the dua', () => {
    // The hadith: on setting off he said "Allāhu akbar" three times, then
    // "Subḥāna lladhī sakhkhara lanā hādhā…", then "Allāhumma innā
    // nasʾaluka…". The entry once began at the last and left the first two
    // to its note.
    const d = DUAS.find(x => x.id === 'travel_journey')!;
    const takbir = 'ٱللَّهُ أَكْبَرُ';
    expect(d.arabic.split(takbir).length - 1).toBe(3);
    expect(d.arabic.startsWith(takbir)).toBe(true);
    const verses = d.arabic.indexOf('سُبْحَانَ ٱلَّذِي سَخَّرَ لَنَا هَٰذَا');
    const dua = d.arabic.indexOf('إِنَّا نَسْأَلُكَ فِي سَفَرِنَا');
    expect(verses).toBeGreaterThan(d.arabic.lastIndexOf(takbir));
    expect(dua).toBeGreaterThan(verses);
    expect(d.transliteration.match(/Allāhu akbar/g)).toHaveLength(3);
    expect(d.translation.match(/Allah is the Greatest/g)).toHaveLength(3);
    expect(d.source).toMatch(/Sahih Muslim 1342/);
  });
});

/**
 * The duas quoted from the hadith the app serves — #179. That each text is
 * in its collection is held by `scripts/hadith/check-duas.ts`, which needs
 * the built packs; this is what can be held without them.
 */
describe('the duas quoted from the app’s hadith', () => {
  const letters = (s: string) =>
    s
      .replace(/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/[^\u0621-\u064a]/g, '');

  it('names one of the seven collections and a number in it', () => {
    for (const d of HADITH_DUAS) {
      expect(d.source).toMatch(
        /^(Sahih al-Bukhari|Sahih Muslim|Sunan Abi Dawud|Jami at-Tirmidhi|Sunan an-Nasai|Sunan Ibn Majah|Muwatta Malik) \d+( — .+)?$/,
      );
    }
  });

  it('is titled in all thirteen languages, and so is each category', () => {
    for (const l of LOCALES) {
      const duas = localeFile(l).duas;
      for (const d of HADITH_DUAS) expect(duas[d.id]?.title).toBeTruthy();
      for (const c of DUA_CATEGORIES) expect(duas.cat[c]).toBeTruthy();
    }
    const en = localeFile('en').duas;
    for (const d of HADITH_DUAS) expect(en[d.id].title).toBe(d.titleEn);
  });

  it('gives a category no text it already has', () => {
    for (const c of DUA_CATEGORIES) {
      const said = duasByCategory(c).filter(d => d.category === c)
        // The takbir at the Black Stone, and the seven at a jamrah.
        .map(d => letters(d.arabic) + (d.repeat ?? ''));
      expect(new Set(said).size).toBe(said.length);
    }
  });

  it('leaves no Arabic letter or vowel mark in the pronunciation', () => {
    for (const d of HADITH_DUAS) {
      expect(d.transliteration.replace(/ﷺ/g, '')).not.toMatch(/[\u0600-\u06ff]/);
      expect(d.translation.length).toBeGreaterThan(5);
    }
  });
});

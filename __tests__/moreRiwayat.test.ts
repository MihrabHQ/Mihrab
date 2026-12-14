/**
 * The four canonical riwāyāt added beside Warsh, Qālūn and Shuʿbah:
 * al-Dūrī and al-Sūsī (ʿan Abī ʿAmr, in the count the King Fahd Complex's
 * Dūrī muṣḥaf prints), and al-Bazzī and Qunbul (ʿan Ibn Kathīr, Makkī count).
 */
import {
  RIWAYAT,
  coerceRiwayahId,
  readingOf,
  riwayahAvailable,
  riwayahById,
  riwayahFontFamily,
  type RiwayahId,
} from '../src/quran/riwayat';
import {
  _resetRiwayahDataCacheForTests,
  _setRiwayahDataForTests,
} from '../src/quran/riwayahData';
import {
  _resetRiwayahAudioCacheForTests,
  filesOf,
  hafsSpan,
  riwayahAyahOf,
  sameAyahCount,
} from '../src/quran/riwayahAudio';
import { recordedAyahs } from '../src/quran/audio/recordedAyahs';
import { skeleton } from '../src/quran/juzCheck';
import { coversHafs, type AlignedVerse } from '../src/quran/hafsAlignment';
import { ayahCount } from '../src/quran/ayahIndex';
import { FONTS } from '../src/theme/typography';
import { mergeQunbulJinn, type RiwayahDataset, type SourceVerse } from '../src/quran/riwayahImport';

const NEW_IDS: readonly RiwayahId[] = ['duri', 'susi', 'bazzi', 'qunbul'];

const TINY_DATASET: RiwayahDataset = {
  pages: [{ page: 1, juz: 1, start: { surah: 1, ayah: 1 }, end: null }],
  surahs: [],
  ayahCounts: [7],
  text: { '1:1': 'ٱلْحَمْدُ لِلَّهِ' },
};

afterEach(() => {
  _resetRiwayahDataCacheForTests();
  _resetRiwayahAudioCacheForTests();
});

describe('new canonical riwayat definitions', () => {
  it('registers duri, susi, bazzi and qunbul with own readings and direct sources', () => {
    for (const id of NEW_IDS) {
      expect(coerceRiwayahId(id)).toBe(id);
      const def = riwayahById(id);
      expect(def.id).toBe(id);
      expect(def.reading).toBe(id);
      expect(readingOf(id)).toBe(id);
      expect(def.render).toBe('unicode');
      expect(def.source?.direct).toMatch(/^https:\/\/api\.quranpedia\.net\/v1\/mushafs\/\d+$/);
      expect(def.font).toBeDefined();
    }
    expect(RIWAYAT.map(r => r.id)).toEqual(
      expect.arrayContaining(['hafs', 'indopak', 'warsh', 'qalun', 'shubah', ...NEW_IDS]),
    );
  });

  it('requires the v3.0 face for susi and bazzi, while duri and qunbul fall back to Amiri', () => {
    for (const id of ['susi', 'bazzi'] as const) {
      _setRiwayahDataForTests(id, TINY_DATASET);
      expect(riwayahFontFamily(riwayahById(id))).toBeNull();
      expect(riwayahAvailable(id)).toBe(false);

      _setRiwayahDataForTests(id, TINY_DATASET, `MihrabRiwayah_${id}`);
      expect(riwayahFontFamily(riwayahById(id))).toBe(`MihrabRiwayah_${id}`);
      expect(riwayahAvailable(id)).toBe(true);
    }

    for (const id of ['duri', 'qunbul'] as const) {
      _setRiwayahDataForTests(id, TINY_DATASET);
      expect(riwayahFontFamily(riwayahById(id))).toBe(FONTS.arabicQuran);
      expect(riwayahAvailable(id)).toBe(true);
    }
  });
});

describe('Unicode 14 Arabic Extended-B folding and an al-Fātiḥah whose basmalah is not numbered', () => {
  it('folds KFGQPC v3.0 contextual hamzat al-waṣl alifs (U+0870–U+0882) to plain alif', () => {
    // Sūsī 1:1 in KFGQPC v3.0 encoding uses U+0875 (ࡵ) for hamzat al-waṣl.
    const susiV3 = 'ࡵ۬لۡحَمۡدُ لِلَّهِ رَبِّ ࡵ۬لۡعَٰلَمِينَ';
    const hafs = 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ';
    expect(skeleton(susiV3)).toBe(skeleton(hafs));
  });

  it('allows Surah 1 to omit Ḥafṣ 1:1 (basmalah) while rejecting any other omission', () => {
    const full: AlignedVerse[] = [];
    for (let s = 1; s <= 114; s++) {
      const n = ayahCount(s);
      for (let a = 1; a <= n; a++) {
        if (s === 1 && a === 1) continue;
        full.push({ surah: s, ayah: s === 1 ? a - 1 : a, text: 'x', hafs: [a] });
      }
    }
    expect(coversHafs(full)).toBeNull();

    // Missing 1:2 (not the basmalah) is still refused.
    const missingSecond = full.filter(v => !(v.surah === 1 && v.hafs[0] === 2));
    expect(coversHafs(missingSecond)).toMatch(/surah 1/);

    // Missing 2:1 in Surah 2 is still refused.
    const missingSurah2 = full.filter(v => !(v.surah === 2 && v.hafs[0] === 1));
    expect(coversHafs(missingSurah2)).toMatch(/surah 2/);
  });
});

describe('the ayah count mapping of Abū ʿAmr\'s two and Ibn Kathīr\'s two', () => {
  it('groups identical counts and distinguishes different ones', () => {
    expect(sameAyahCount('duri', 'susi')).toBe(true);
    expect(sameAyahCount('duri', 'hafs')).toBe(false);
    expect(sameAyahCount('duri', 'warsh')).toBe(false);
    // Ibn Kathīr's two share the Makkan count, in every surah.
    expect(sameAyahCount('bazzi', 'qunbul')).toBe(true);
    expect(sameAyahCount('bazzi', 'hafs')).toBe(false);
  });

  it('maps al-Dūrī\'s and al-Sūsī\'s al-Fātiḥah (1:1 → Ḥafṣ 2, 1:6–1:7 → Ḥafṣ 7)', () => {
    for (const id of ['duri', 'susi'] as const) {
      expect(hafsSpan(id, 1, 1)).toEqual([2, 2]);
      expect(hafsSpan(id, 1, 6)).toEqual([7, 7]);
      expect(hafsSpan(id, 1, 7)).toEqual([7, 7]);
      expect(filesOf(id, 1, 7, true)).toEqual([]);
      expect(recordedAyahs(id, 'hafs', 1, 1, false)).toEqual([2, 2]);
    }
  });

  it('al-Jinn is 28 ayahs for both of Ibn Kathīr\'s, ended where the Makkan count ends them', () => {
    for (const id of ['bazzi', 'qunbul'] as const) {
      expect(hafsSpan(id, 72, 22)).toEqual([22, 22]);
      expect(hafsSpan(id, 72, 23)).toEqual([22, 23]);
      expect(hafsSpan(id, 72, 24)).toEqual([24, 24]);
      expect(hafsSpan(id, 72, 28)).toEqual([28, 28]);
      expect(riwayahAyahOf(id, 72, 28)).toBe(28);
    }
  });
});

/**
 * Quranpedia's Qunbul export ends an ayah of al-Jinn at «أَحَدٞ» (which the
 * Makkan count does) AND at «مُلۡتَحَدًا» (which it does not): twenty-nine
 * ayahs of a surah that is twenty-eight in every count. Seen on an emulator
 * as a 29th ayah on page 573.
 */
describe('al-Jinn in the Qunbul export', () => {
  const tags: number[][] = [];
  for (let n = 1; n <= 22; n++) tags.push([n]);
  tags.push([22, 23], [24], [25], [26], [27], [28], [2]);
  const file = (): SourceVerse[] =>
    tags.map((number_in_hafs, i) => ({
      verse_key: `72:${i + 1}`,
      text: `ayah-${i + 1}`,
      page_number: 573,
      number_in_hafs,
    }));

  it('is put back to 28: the two halves joined, the rest renumbered', () => {
    const fixed = mergeQunbulJinn(file())!;
    expect(fixed).toHaveLength(28);
    expect(fixed.map(v => v.verse_key)).toEqual(Array.from({ length: 28 }, (_, i) => `72:${i + 1}`));
    expect(fixed[21]).toMatchObject({ text: 'ayah-22', number_in_hafs: [22] });
    expect(fixed[22]).toMatchObject({ text: 'ayah-23 ayah-24', number_in_hafs: [22, 23] });
    expect(fixed[23]).toMatchObject({ text: 'ayah-25', number_in_hafs: [24] });
    expect(fixed[27]).toMatchObject({ text: 'ayah-29', number_in_hafs: [28] });
  });

  it('loses no word of the text', () => {
    const words = (vs: SourceVerse[]) => vs.map(v => v.text).join(' ');
    expect(words(mergeQunbulJinn(file())!)).toBe(words(file()));
  });

  it('touches nothing that is not exactly that shape', () => {
    expect(mergeQunbulJinn(file().slice(0, 28))).toBeNull();
    const other = file();
    other[28].number_in_hafs = [28];
    expect(mergeQunbulJinn(other)).toBeNull();
  });
});

describe('download manager and GitHub primary mirror wiring', () => {
  it('tries GitHub data-riwayah-v1 primary before Quranpedia backup for every font', () => {
    const { RIWAYAH_FONTS, riwayahFontUrls } = require('../src/quran/riwayahFonts');
    for (const id of NEW_IDS) {
      const [primary, backup] = riwayahFontUrls(RIWAYAH_FONTS[id]);
      expect(primary).toMatch(
        /^https:\/\/github\.com\/MihrabHQ\/Mihrab\/releases\/download\/data-riwayah-v1\//,
      );
      expect(backup).toMatch(/^https:\/\/quranpedia\.net\/assets\/fonts\/arabic\//);
    }
  });
});

describe('Ottoman / Turkish Diyanet Ḥafṣ print', () => {
  it('is registered as a Ḥafṣ print with Kufan count, tajwīd support, and pinned data-ottoman-v1 URLs', () => {
    const {
      OTTOMAN_FONT,
      OTTOMAN_TAJWEED,
      OTTOMAN_TEXT,
      ottomanFontUrls,
      ottomanTajweedUrl,
      ottomanTextUrls,
    } = require('../src/quran/ottomanSource');
    const { riwayahHasTajweed } = require('../src/quran/tajweed/rules');

    expect(coerceRiwayahId('ottoman')).toBe('ottoman');
    const def = riwayahById('ottoman');
    expect(def.reading).toBe('hafs');
    expect(readingOf('ottoman')).toBe('hafs');
    expect(sameAyahCount('ottoman', 'hafs')).toBe(true);
    expect(riwayahHasTajweed('ottoman')).toBe(true);
    expect(def.font).toBe(OTTOMAN_FONT);

    const [textPrimary, textBackup] = ottomanTextUrls();
    expect(textPrimary).toContain('/data-ottoman-v1/ottoman.json');
    expect(textBackup).toContain('raw.githubusercontent.com/alperenugus/Kuran/');

    const [fontPrimary, fontBackup] = ottomanFontUrls();
    expect(fontPrimary).toContain('/data-ottoman-v1/ScheherazadeNew-Regular.ttf');
    expect(fontBackup).toContain('ScheherazadeNew-Regular.ttf');

    expect(ottomanTajweedUrl()).toContain('/data-ottoman-v1/tajweed-ottoman.json');
    expect(OTTOMAN_TEXT.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(OTTOMAN_FONT.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(OTTOMAN_TAJWEED.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
});

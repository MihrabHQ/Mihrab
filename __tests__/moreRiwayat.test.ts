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
  meaningSpan,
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

  it('maps al-Dūrī\'s and al-Sūsī\'s al-Fātiḥah (1:1 → Ḥafṣ 1–2, 1:6–1:7 → Ḥafṣ 7)', () => {
    // Ayah 1 is "al-ḥamdu li-llāh", but the basmalah before it is recited
    // all the same: it is heard with ayah 1, as in Warsh.
    for (const id of ['duri', 'susi'] as const) {
      expect(hafsSpan(id, 1, 1)).toEqual([1, 2]);
      expect(hafsSpan(id, 1, 2)).toEqual([3, 3]);
      expect(hafsSpan(id, 1, 6)).toEqual([7, 7]);
      expect(hafsSpan(id, 1, 7)).toEqual([7, 7]);
      expect(filesOf(id, 1, 7, true)).toEqual([]);
      expect(recordedAyahs(id, 'hafs', 1, 1, false)).toEqual([1, 2]);
    }
  });

  it('gives each ayah the Ḥafṣ meaning it is, not the one with its number', () => {
    // Ḥafṣ itself, and Shuʿbah, are their own numbers.
    expect(meaningSpan('hafs', 2, 5)).toEqual([5, 5]);
    expect(meaningSpan('shubah', 1, 1)).toEqual([1, 1]);
    for (const id of ['duri', 'susi', 'warsh', 'qalun'] as const) {
      // "al-ḥamdu li-llāh": not the basmalah recited before it.
      expect(meaningSpan(id, 1, 1)).toEqual([2, 2]);
      // "māliki yawmi al-dīn" is Ḥafṣ 4.
      expect(meaningSpan(id, 1, 3)).toEqual([4, 4]);
      // Al-Baqarah 2:1 is Ḥafṣ 1 and 2, and every ayah after is one on.
      expect(meaningSpan(id, 2, 1)).toEqual([1, 2]);
      expect(meaningSpan(id, 2, 2)).toEqual([3, 3]);
    }
    // Ibn Kathīr's two number the basmalah, as Ḥafṣ does.
    expect(meaningSpan('bazzi', 1, 1)).toEqual([1, 1]);
    expect(meaningSpan('qunbul', 1, 3)).toEqual([3, 3]);
  });

  it('plays the whole of al-Fātiḥah, basmalah first, in every count', () => {
    const counts: Partial<Record<RiwayahId, number>> = {
      warsh: 7, qalun: 7, duri: 7, susi: 7, bazzi: 7, qunbul: 7,
    };
    for (const [id, n] of Object.entries(counts) as [RiwayahId, number][]) {
      const queued: number[] = [];
      for (let a = 1; a <= n; a++) queued.push(...filesOf(id, 1, a, a > 1));
      expect({ id, queued }).toEqual({ id, queued: [1, 2, 3, 4, 5, 6, 7] });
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

/**
 * Quranpedia marks its Warsh and Dūrī texts as matching the print and its
 * Sūsī, Bazzī and Qunbul texts as not matching one. The notice on the first
 * switch said of all of them that a page starts and ends where the printed
 * one does.
 */
describe('a muṣḥaf nobody says matches a print', () => {
  it('is marked, and only the three are', () => {
    const marked = RIWAYAT.filter(r => r.unprinted).map(r => r.id);
    expect(marked).toEqual(['susi', 'bazzi', 'qunbul']);
  });

  it('gets its own notice on the first switch, not the one that says the pages match', () => {
    const { readFileSync } = require('fs');
    const src = readFileSync(require('path').join(__dirname, '..', 'src', 'quran', 'useSwitchRiwayah.tsx'), 'utf8');
    const unprinted = src.indexOf('target.unprinted');
    const reflow = src.indexOf("t('quran.riwayahReflowTitle'");
    expect(unprinted).toBeGreaterThan(0);
    expect(unprinted).toBeLessThan(reflow);
    expect(src).toMatch(/setQuranPrefs\(\{ unprintedNoticeSeen: true \}\);[\s\S]{0,120}setShown\(/);
    expect(src).toContain("t('quran.riwayahUnprintedTitle'");
  });
});

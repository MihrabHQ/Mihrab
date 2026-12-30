/**
 * Android Auto: the tree the car is given, and where a juz begins.
 */
import { readFileSync } from 'fs';
import path from 'path';
import {
  carLive,
  carTree,
  carJuzStart,
  JUZ_STARTS_HAFS,
  TAB_LISTEN,
  TAB_QURAN,
  TAB_HIFZ,
  TAB_RECITERS,
  DIR_SURAHS,
  DIR_JUZ,
  DIR_PASSAGES,
  DIR_PRAYERS,
} from '../src/car/carCatalogue';
import { parseCarMediaId } from '../src/car/carIds';
import { setCarPrayerDays, _resetCarNextPrayerForTests } from '../src/car/carNextPrayer';
import { juzStarts } from '../src/quran/juzCheck';
import { findPageForAyah, pagesForRiwayah } from '../src/quran/pages';
import { SURAHS } from '../src/quran/quran';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');
const kotlin = read('android/app/src/main/java/com/prayer_times/CarCatalogue.kt');
const service = read('android/app/src/main/java/com/prayer_times/player/MihrabPlaybackService.kt');
const session = read('android/app/src/main/java/com/prayer_times/player/MihrabSession.kt');
const NOW = new Date(2026, 11, 11, 10, 0, 0);

describe('the tree', () => {
  const tree = carTree(NOW, new Set(['husary']));

  it('has at most four tabs, each a folder with rows and an icon that exists', () => {
    expect(tree.v).toBe(2);
    expect(tree.tabs.length).toBeLessThanOrEqual(4);
    expect(tree.tabs.map(t => t.id)).toEqual([TAB_LISTEN, TAB_QURAN, TAB_RECITERS]);
    for (const tab of tree.tabs) {
      expect(tree.nodes[tab.id].length).toBeGreaterThan(0);
      expect(() => read(`android/app/src/main/res/drawable/${tab.icon}.xml`)).not.toThrow();
    }
    // The fourth, for someone with a hifz plan, has its icon too.
    expect(() => read('android/app/src/main/res/drawable/ic_car_hifz.xml')).not.toThrow();
    expect(tree.nodes[TAB_HIFZ]).toEqual([]);
  });

  it('names all 114 under their juz, and all 30', () => {
    expect(tree.nodes[DIR_SURAHS]).toHaveLength(114);
    expect(tree.nodes[DIR_JUZ]).toHaveLength(30);
    expect(tree.nodes[DIR_SURAHS][0]).toMatchObject({ id: 's:1', k: 'play' });
    expect(tree.nodes[DIR_SURAHS][113].id).toBe('s:114');
    // Headings only group rows that follow one another: they never go back.
    let last = '';
    const seen = new Set<string>();
    for (const row of tree.nodes[DIR_SURAHS]) {
      if (row.g !== last) {
        expect(seen.has(row.g as string)).toBe(false);
        seen.add(row.g as string);
        last = row.g as string;
      }
    }
  });

  it('gives every row a title, and an id that plays or a folder that exists', () => {
    for (const [folder, rows] of Object.entries(tree.nodes)) {
      for (const row of rows) {
        expect(row.t.trim()).not.toBe('');
        if (row.k === 'play') expect(parseCarMediaId(row.id)).not.toBeNull();
        if (row.k === 'dir') expect(tree.nodes[row.id]).toBeDefined();
        expect(folder).toMatch(/^(tab|dir):/);
      }
    }
  });

  it('lists carry on, what suits now, and shuffle under Tilawah', () => {
    const ids = tree.nodes[TAB_LISTEN].map(r => r.id);
    expect(ids[0]).toBe('resume');
    expect(ids[ids.length - 1]).toBe('shuffle');
    // A Friday morning: Al-Kahf is among what suits it.
    expect(ids).toContain('s:18');
  });

  it('puts the chosen reciter first and marks what is on the phone', () => {
    const reciters = tree.nodes[TAB_RECITERS];
    expect(reciters[0].id).toBe('r:husary');
    expect(reciters[0].d).toBe(1);
    expect(reciters.filter(r => r.d === 1)).toHaveLength(1);
    expect(reciters.length).toBeGreaterThan(5);
  });

  it('holds the passages as ranges that say what they are', () => {
    expect(tree.nodes[DIR_PASSAGES].map(r => r.id)).toEqual(['s:1', 'p:2:255-2:255', 'p:2:285-2:286', 'p:112:1-114:6']);
  });

  it('can be searched: every indexed name leads to a row that plays', () => {
    const playable = new Set(Object.values(tree.nodes).flat().filter(r => r.k === 'play').map(r => r.id));
    expect(tree.search.length).toBeGreaterThan(300);
    for (const [key, id] of tree.search) {
      expect(key).toMatch(/^[\p{L}\p{N}]+$/u);
      expect(playable.has(id)).toBe(true);
    }
    for (const kind of new Set(tree.search.map(([, id]) => id[0]))) expect(tree.kinds[kind]).toBeTruthy();
  });
});

describe('the next prayer', () => {
  afterEach(() => _resetCarNextPrayerForTests());
  const day = { Fajr: '05:59', Sunrise: '08:30', Dhuhr: '11:45', Asr: '13:10', Maghrib: '14:50', Isha: '16:40' };

  it('is not listed unless the reader asked for it', () => {
    setCarPrayerDays(day, day, NOW);
    expect(carTree(NOW).nodes[TAB_LISTEN][0].id).toBe('resume');
    expect(carTree(NOW).nodes[DIR_PRAYERS]).toBeUndefined();
  });

  it('heads Tilawah with the next one and its time, and opens to the day', () => {
    setCarPrayerDays(day, day, NOW);
    const tree = carTree(NOW, new Set(), true);
    const row = tree.nodes[TAB_LISTEN][0];
    expect(row).toMatchObject({ id: DIR_PRAYERS, k: 'dir' });
    expect(row.t).toContain('11:45');
    // A time, never a countdown: the car reads the row once.
    expect(`${row.t} ${row.s}`).not.toMatch(/\bmin\b|\bin \d/);
    expect(tree.nodes[DIR_PRAYERS]).toHaveLength(5);
    expect(tree.nodes[DIR_PRAYERS].every(r => r.k === 'info')).toBe(true);
    expect(tree.nodes[TAB_LISTEN][1].id).toBe('resume');
  });

  it('is tomorrow’s Fajr after Isha, and nothing with no times or another day’s', () => {
    setCarPrayerDays(day, day, NOW);
    const late = new Date(2026, 11, 11, 22, 0, 0);
    expect(carTree(late, new Set(), true).nodes[TAB_LISTEN][0].t).toContain('05:59');
    const nextDay = new Date(2026, 11, 12, 10, 0, 0);
    expect(carTree(nextDay, new Set(), true).nodes[TAB_LISTEN][0].id).toBe('resume');
    setCarPrayerDays(null, null, NOW);
    expect(carTree(NOW, new Set(), true).nodes[TAB_LISTEN][0].id).toBe('resume');
  });
});

describe('the live part', () => {
  it('before any listen, the row starts Al-Fatihah and no surah is marked', () => {
    const live = carLive();
    expect(live.v).toBe(2);
    expect(live.resume.t.trim()).not.toBe('');
    expect(live.at).toBeNull();
  });
});

describe('the Kotlin side', () => {
  it('reads the two documents under the names they are written with', () => {
    for (const key of ['"tabs"', '"nodes"', '"search"', '"kinds"', '"resume"', '"at"', '"id"', '"k"', '"t"', '"s"', '"g"', '"d"', '"p"', '"icon"']) {
      expect(kotlin).toContain(key);
    }
    expect(kotlin).toContain('private const val VERSION = 2');
    const js = read('src/car/carCatalogue.ts');
    expect(js).toContain('const doc = `{"${part}":${json}}`;');
    expect(js).toContain('await native.setAndroidCarCatalogue(doc);');
    expect(kotlin).toContain('private const val KEY_TREE = "tree"');
    expect(kotlin).toContain('private const val KEY_LIVE = "live"');
  });

  it('folds what is typed the way the index was folded', () => {
    // The two character classes, written the same on both sides.
    const ts = read('src/quran/audio/reciters.ts');
    expect(ts).toContain('[\\u0300-\\u036f\\u064b-\\u065f\\u0670\\u06d6-\\u06ed\\u0640]');
    expect(kotlin).toContain('[\\\\u0300-\\\\u036f\\\\u064b-\\\\u065f\\\\u0670\\\\u06d6-\\\\u06ed\\\\u0640]');
    expect(kotlin).toContain('"^(al|el)"');
    expect(ts).toContain('/^(al|el)/');
  });

  it('tells the car about every folder the tree can have', () => {
    for (const id of [TAB_LISTEN, TAB_QURAN, TAB_HIFZ, TAB_RECITERS, DIR_SURAHS, DIR_JUZ, DIR_PASSAGES, DIR_PRAYERS]) {
      expect(service).toContain(`"${id}"`);
    }
  });

  it('answers the search box, and the system’s own player with the one thing to resume', () => {
    expect(session).toContain('BROWSER_SERVICE_EXTRAS_KEY_SEARCH_SUPPORTED, true');
    expect(session).toMatch(/override fun onSearch\([\s\S]{0,600}CarCatalogue\.search\(/);
    expect(session).toContain('params?.isRecent == true -> CarCatalogue.RECENT_ROOT');
  });
});

describe('where a juz begins', () => {
  it('is thirty real ayahs, in order', () => {
    expect(JUZ_STARTS_HAFS).toHaveLength(30);
    let last = 0;
    for (const [surah, ayah] of JUZ_STARTS_HAFS) {
      expect(ayah).toBeGreaterThanOrEqual(1);
      expect(ayah).toBeLessThanOrEqual(SURAHS[surah - 1].ayahCount);
      const at = surah * 1000 + ayah;
      expect(at).toBeGreaterThan(last);
      last = at;
    }
  });

  it('is never later than the page rail says, and never more than a page before it', () => {
    const byPage = juzStarts(pagesForRiwayah());
    JUZ_STARTS_HAFS.forEach(([surah, ayah], i) => {
      const exact = findPageForAyah(surah, ayah);
      const rail = findPageForAyah(byPage[i].surah, byPage[i].ayah);
      expect(rail - exact).toBeGreaterThanOrEqual(0);
      expect(rail - exact).toBeLessThanOrEqual(1);
      expect(surah * 1000 + ayah).toBeLessThanOrEqual(byPage[i].surah * 1000 + byPage[i].ayah);
    });
  });

  it('is what "play juz 4" starts from', () => {
    expect(carJuzStart(4)).toEqual({ surah: 3, ayah: 93 });
    expect(carJuzStart(30)).toEqual({ surah: 78, ayah: 1 });
    expect(carJuzStart(31)).toBeNull();
  });
});

it('a car connected before the app was ever opened names the surahs as the app does', () => {
  const xml = read('android/app/src/main/res/values/surah_names.xml');
  const names = [...xml.matchAll(/<item>(.*?)<\/item>/g)].map(m => (m[1] ?? '').replace(/\\'/g, "'").replace(/&amp;/g, '&'));
  expect(names).toEqual(SURAHS.map(s => s.romanized));
  expect(kotlin).toContain('getStringArray(R.array.surah_names)');
});

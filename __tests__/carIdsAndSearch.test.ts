/**
 * Android Auto: what a row is called, and what a spoken request means.
 *
 * The ids cross two languages and outlive both processes (the car keeps
 * them), so their forms are pinned here and against the Kotlin that writes
 * them. The search is what a driver's voice lands on: wrong is a different
 * surah playing at 110 km/h, and nothing found must stay nothing.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { carJuzId, carSurahId, parseCarMediaId, CAR_ID_RESUME } from '../src/car/carIds';
import { carIdForQuery } from '../src/car/carSearch';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('media ids', () => {
  it('round-trips the forms', () => {
    expect(parseCarMediaId(carSurahId(18))).toEqual({ kind: 'surah', surah: 18, ayah: 1 });
    expect(parseCarMediaId(carSurahId(2, 255))).toEqual({ kind: 'surah', surah: 2, ayah: 255 });
    expect(carSurahId(2, 1)).toBe('s:2');
    expect(parseCarMediaId(carJuzId(30))).toEqual({ kind: 'juz', juz: 30 });
    expect(parseCarMediaId(CAR_ID_RESUME)).toEqual({ kind: 'resume' });
  });

  it('answers null for what it does not know, never a guess', () => {
    for (const id of ['', 's:0', 's:115', 'j:0', 'j:31', 's:x', 'tab:quran', 'dir:surahs', null, undefined, 18]) {
      expect(parseCarMediaId(id)).toBeNull();
    }
  });

  it('is what the Kotlin side lists', () => {
    const kt = read('android/app/src/main/java/com/prayer_times/CarCatalogue.kt');
    expect(kt).toContain('fun surahId(surah: Int) = "s:$surah"');
    expect(kt).toContain('fun juzId(juz: Int) = "j:$juz"');
    expect(kt).toContain(`const val ID_RESUME = "${CAR_ID_RESUME}"`);
  });
});

describe('what the driver said', () => {
  it.each([
    ['surah yasin', 's:36'],
    ['Play Surah Ya-Sin', 's:36'],
    ['yaseen', 's:36'],
    ['يس', 's:36'],
    ['سورة الكهف', 's:18'],
    ['al kahf', 's:18'],
    ['Al-Kahf', 's:18'],
    ['the cave', 's:18'],
    ['surah 36', 's:36'],
    ['112', 's:112'],
    ['surah al baqarah', 's:2'],
    ['al-mulk', 's:67'],
    ['an nas', 's:114'],
    ['play juz 30', 'j:30'],
    ["juz' 2", 'j:2'],
    ['juz amma', 'j:30'],
    ['الجزء ٣٠', 'j:30'],
  ])('%s → %s', (said, id) => {
    expect(carIdForQuery(said)).toBe(id);
  });

  it('prefers the title the car sorted out of the words', () => {
    expect(carIdForQuery('play yasin by husary on mihrab', 'Yasin')).toBe('s:36');
  });

  it('finds nothing in nothing, in noise, and in what is not a surah', () => {
    for (const said of ['', '   ', 'play', 'play some quran', 'surah', 'something else entirely', 'juz 31', 'surah 115', 'a']) {
      expect(carIdForQuery(said)).toBeNull();
    }
    expect(carIdForQuery(null)).toBeNull();
  });

  it('does not take a short word for part of a longer name', () => {
    // "nas" is An-Nās, not An-Naṣr; and three letters inside a name are nobody.
    expect(carIdForQuery('nas')).toBe('s:114');
    expect(carIdForQuery('rah')).toBeNull();
  });
});

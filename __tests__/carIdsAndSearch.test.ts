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
import { carHifzId, carJuzId, carPassageId, carReciterId, carSurahId, parseCarMediaId, CAR_ID_RESUME } from '../src/car/carIds';
import { carIdForQuery, carReciterForQuery } from '../src/car/carSearch';
import { splitReciter } from '../src/car/carPlaybackTask';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('media ids', () => {
  it('round-trips the forms', () => {
    expect(parseCarMediaId(carSurahId(18))).toEqual({ kind: 'surah', surah: 18, ayah: 1 });
    expect(parseCarMediaId(carSurahId(2, 255))).toEqual({ kind: 'surah', surah: 2, ayah: 255 });
    expect(carSurahId(2, 1)).toBe('s:2');
    expect(parseCarMediaId(carJuzId(30))).toEqual({ kind: 'juz', juz: 30 });
    expect(parseCarMediaId(CAR_ID_RESUME)).toEqual({ kind: 'resume' });
    expect(parseCarMediaId('shuffle')).toEqual({ kind: 'shuffle' });
    const from = { surah: 112, ayah: 1 };
    const to = { surah: 114, ayah: 6 };
    expect(parseCarMediaId(carPassageId(from, to))).toEqual({ kind: 'range', from, to, loop: false });
    // A hifz portion is the same ayahs, round and round.
    expect(parseCarMediaId(carHifzId(from, to))).toEqual({ kind: 'range', from, to, loop: true });
    expect(parseCarMediaId(carReciterId('husary'))).toEqual({ kind: 'reciter', reciterId: 'husary' });
  });

  it('answers null for what it does not know, never a guess', () => {
    for (const id of ['', 's:0', 's:115', 'j:0', 'j:31', 's:x', 'tab:quran', 'dir:surahs', 'p:2:10-2:5', 'p:3:1-2:1', 'h:0:1-1:1', 'r:', 'r:a b', 'info:prayer:Fajr', null, undefined, 18]) {
      expect(parseCarMediaId(id)).toBeNull();
    }
  });

  it('is what the Kotlin side falls back to, and searches numbers into', () => {
    const kt = read('android/app/src/main/java/com/prayer_times/CarCatalogue.kt');
    expect(kt).toContain(`const val ID_RESUME = "${CAR_ID_RESUME}"`);
    expect(kt).toContain('make("s:$n", "Surah $n", "play")');
    expect(kt).toContain('exact += "s:$n"');
    expect(kt).toContain('exact += "j:$n"');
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
    ['ayat al kursi', 'p:2:255-2:255'],
    ['Ayatul Kursi', 'p:2:255-2:255'],
    ['آية الكرسي', 'p:2:255-2:255'],
    ['the three quls', 'p:112:1-114:6'],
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

describe('whose voice', () => {
  it('finds a reciter by a name, a spelling or one long word of it', () => {
    expect(carReciterForQuery('Al-Husary')).toBe('husary');
    expect(carReciterForQuery('husari')).toBe('husary');
    expect(carReciterForQuery('الحصري')).toBe('husary');
    expect(carReciterForQuery('')).toBeNull();
    expect(carReciterForQuery('ab')).toBeNull();
    expect(carReciterForQuery('nobody at all')).toBeNull();
  });

  it('takes "by …" off what was said', () => {
    expect(splitReciter('surah yasin by al husary')).toEqual({ rest: 'surah yasin', artist: 'al husary' });
    expect(splitReciter('surah yasin by husary on Mihrab')).toEqual({ rest: 'surah yasin', artist: 'husary' });
    expect(splitReciter('سورة يس بصوت الحصري')).toEqual({ rest: 'سورة يس', artist: 'الحصري' });
    expect(splitReciter('surah yasin')).toEqual({ rest: 'surah yasin', artist: null });
    expect(splitReciter(null)).toEqual({ rest: '', artist: null });
  });
});

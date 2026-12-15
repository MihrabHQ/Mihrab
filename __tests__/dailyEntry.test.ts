/**
 * What each way into the card editor hands it (docs/daily-cards-plan.md §4.5).
 */
import { DAILY_CARDS } from '../src/config/features';
import { dailyAyahCardSubject, dailyHadithCardSubject, readerAyahCardSubject, readerHadithCardSubject } from '../src/daily/entry';
import { unitInRiwayah } from '../src/daily/riwayahUnit';
import { DAILY_AREAS, DAILY_IDS, dailyHadithId } from '../src/hadith/daily';
import { dailyAyahPick, dailyAyahUnit, verseOfTheDayRef } from '../src/quran/dailyAyah';

const DAYS = Array.from({ length: 60 }, (_, i) => new Date(2027, 0, 1 + i));

describe('the flag', () => {
  it('is on in development and test builds, and a plain boolean', () => {
    expect(typeof DAILY_CARDS).toBe('boolean');
    expect(DAILY_CARDS).toBe(__DEV__);
  });
});

describe('the ayah of the day as a card', () => {
  it('is the day’s ayah (the same one the Quran screen shows), with its unit, in Ḥafṣ', () => {
    for (const d of DAYS) {
      const s = dailyAyahCardSubject('hafs', d);
      if (s.kind !== 'ayah') throw new Error('not an ayah');
      const ref = verseOfTheDayRef(d);
      expect(s.surah).toBe(ref.surah);
      expect(s.from).toBeLessThanOrEqual(ref.ayah);
      expect(s.to).toBeGreaterThanOrEqual(ref.ayah);
      const pick = dailyAyahPick(d);
      if (pick) {
        expect([s.from, s.to]).toEqual([dailyAyahUnit(pick).from, dailyAyahUnit(pick).to]);
        expect(s.daily?.area).toBe(pick.area);
        expect(s.daily?.scene).toBe(pick.scene);
      } else {
        // No signed-off list: the old rule's ayah alone, and no Recommended row.
        expect(s.daily).toBeUndefined();
        expect(s.from).toBe(s.to);
      }
    }
  });

  it('goes into the reader’s own numbers in another riwāyah', () => {
    for (const d of DAYS) {
      const h = dailyAyahCardSubject('hafs', d);
      const w = dailyAyahCardSubject('warsh', d);
      if (h.kind !== 'ayah' || w.kind !== 'ayah') throw new Error('not an ayah');
      const u = unitInRiwayah('warsh', h.surah, h.from, h.to);
      expect([w.surah, w.from, w.to]).toEqual([h.surah, u.from, u.to]);
    }
  });
});

describe('the hadith of the day as a card', () => {
  it('is the day’s hadith, with its subject area', () => {
    for (const d of DAYS) {
      const s = dailyHadithCardSubject(d);
      const id = dailyHadithId(d);
      if (!id) {
        expect(s).toBeNull();
        continue;
      }
      expect(s).toEqual(expect.objectContaining({ kind: 'hadith', id }));
      if (DAILY_AREAS.length === DAILY_IDS.length) {
        expect(s?.daily?.area).toBe(DAILY_AREAS[DAILY_IDS.indexOf(id.slice(2))]);
      }
    }
  });
});

describe('from the reader', () => {
  it('carries the reader’s numbers and no day’s area', () => {
    expect(readerAyahCardSubject(2, 255)).toEqual({ kind: 'ayah', surah: 2, from: 255, to: 255 });
    expect(readerAyahCardSubject(103, 1, 3)).toEqual({ kind: 'ayah', surah: 103, from: 1, to: 3 });
    expect(readerHadithCardSubject('bukhari:1')).toEqual({ kind: 'hadith', id: 'bukhari:1' });
  });
});

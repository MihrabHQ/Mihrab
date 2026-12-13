/**
 * The rules behind sunnah logging.
 *
 * This is the whole feature's arithmetic — what a tap does, when a day is
 * complete, how far the ring closes, and what breaks a streak. The UI is a
 * thin skin over these, so this is where the guarantees live.
 */
import {
  EMPTY_DAY,
  LEGACY_SUNNAH_TOTAL,
  SUNNAH_TOTAL,
  SUNNAH_UNITS,
  TOMBSTONE_TTL_DAYS,
  coerceSunnahLog,
  computeSunnahStreak,
  cycleSunnah,
  dayAt,
  fieldFor,
  isEmptyDay,
  isSunnahComplete,
  qiyamDays,
  ringSegments,
  setSunnah,
  sunnahCount,
  sunnahFraction,
  sunnahTotal,
  type SunnahDay,
  type SunnahLog,
} from '../src/journal/sunnah';
import { isDuhaUpcoming } from '../src/journal/upcoming';
import { mergeSunnah } from '../src/sync/merge';

const full: SunnahDay = {
  fajr: 1,
  dhuhr: 2,
  maghrib: 1,
  isha: 1,
  witr: true,
  duha: true,
  qiyam: 0,
};

describe('the counts', () => {
  it('is 7 units a day: 1 + 2 + 0 + 1 + 1, plus Witr and Duha (legacy 6)', () => {
    expect(SUNNAH_UNITS).toEqual({
      Fajr: 1,
      Dhuhr: 2,
      Asr: 0,
      Maghrib: 1,
      Isha: 1,
    });
    expect(LEGACY_SUNNAH_TOTAL).toBe(6);
    expect(SUNNAH_TOTAL).toBe(7);
  });

  it('gives Asr no field to write to at all', () => {
    expect(fieldFor('Asr')).toBeNull();
    expect(fieldFor('Fajr')).toBe('fajr');
    expect(fieldFor('Isha')).toBe('isha');
  });
});

describe('cycleSunnah', () => {
  it('logs then clears, for a one-unit prayer', () => {
    expect(cycleSunnah(0, 1)).toBe(1);
    expect(cycleSunnah(1, 1)).toBe(0);
  });

  it('counts one, two, then clears, for a two-unit prayer', () => {
    expect(cycleSunnah(0, 2)).toBe(1);
    expect(cycleSunnah(1, 2)).toBe(2);
    expect(cycleSunnah(2, 2)).toBe(0);
  });

  it('cannot leave zero when the prayer has no sunnah', () => {
    expect(cycleSunnah(0, 0)).toBe(0);
    expect(cycleSunnah(5, 0)).toBe(0);
  });

  it('always returns to zero within max+1 taps, for any max', () => {
    // The property that makes one tile enough: it is always undoable.
    for (let max = 1; max <= 6; max++) {
      let at = 0;
      for (let tap = 0; tap <= max; tap++) at = cycleSunnah(at, max);
      expect(at).toBe(0);
    }
  });

  it('never exceeds the maximum, whatever it is handed', () => {
    for (const bad of [-3, 0.5, 99]) {
      for (let max = 0; max <= 3; max++) {
        const out = cycleSunnah(bad, max);
        expect(out).toBeGreaterThanOrEqual(0);
        expect(out).toBeLessThanOrEqual(max);
      }
    }
  });
});

describe('counting a day', () => {
  it('an untouched day is zero and incomplete', () => {
    expect(sunnahCount(EMPTY_DAY)).toBe(0);
    expect(sunnahFraction(EMPTY_DAY)).toBe(0);
    expect(isSunnahComplete(EMPTY_DAY)).toBe(false);
  });

  it('a full day is complete', () => {
    expect(sunnahCount(full)).toBe(SUNNAH_TOTAL);
    expect(sunnahFraction(full)).toBe(1);
    expect(isSunnahComplete(full)).toBe(true);
  });

  it('Witr alone is one of the seven', () => {
    expect(sunnahCount({ ...EMPTY_DAY, witr: true })).toBe(1);
  });

  it('is not completed by Qiyam — that would make a full day unreachable', () => {
    const lots = { ...full, witr: false, qiyam: 100 };
    expect(isSunnahComplete(lots)).toBe(false);
    expect(sunnahCount(lots)).toBe(SUNNAH_TOTAL - 1);
  });

  it('ignores a stored count above its prayer maximum', () => {
    // Defence in depth: the writer clamps, the reader clamps, and this
    // clamps again, because a 9 in `fajr` must never make a day 150% done.
    expect(sunnahCount({ ...EMPTY_DAY, fajr: 9 })).toBe(1);
    expect(sunnahFraction({ ...full, dhuhr: 99 })).toBe(1);
  });
});

/** How much of the whole line is drawn, as one number. */
const drawn = (f: number) => ringSegments(f).reduce((a, b) => a + b, 0) / 4;

describe('the line round the square', () => {
  it('draws nothing on an untouched day', () => {
    expect(ringSegments(0)).toEqual([0, 0, 0, 0]);
  });

  it('closes only on a complete day', () => {
    expect(ringSegments(sunnahFraction(full))).toEqual([1, 1, 1, 1]);
    // One short leaves the last side unfinished, so the gap is visible.
    const short = ringSegments(sunnahFraction({ ...full, witr: false }));
    expect(short[3]).toBeLessThan(1);
  });

  it('fills one side at a time, in order, leaving the rest empty', () => {
    // An eighth of the way round is an eighth of the FIRST side only —
    // that is what makes it read as a quantity rather than a fade.
    expect(ringSegments(0.125)).toEqual([0.5, 0, 0, 0]);
    // Half way round is the first two sides whole and the last two blank.
    expect(ringSegments(0.5)).toEqual([1, 1, 0, 0]);
    expect(ringSegments(0.75)).toEqual([1, 1, 1, 0]);
  });

  it('draws exactly the fraction it is given, all the way round', () => {
    for (let n = 0; n <= SUNNAH_TOTAL; n++) {
      expect(drawn(n / SUNNAH_TOTAL)).toBeCloseTo(n / SUNNAH_TOTAL, 10);
    }
  });

  it('never goes backwards as the day fills up', () => {
    let previous = -1;
    const day: SunnahDay = { ...EMPTY_DAY };
    const order: Array<() => void> = [
      () => { day.fajr = 1; },
      () => { day.duha = true; },
      () => { day.dhuhr = 1; },
      () => { day.dhuhr = 2; },
      () => { day.maghrib = 1; },
      () => { day.isha = 1; },
      () => { day.witr = true; },
    ];
    for (const step of order) {
      step();
      const now = drawn(sunnahFraction(day));
      // Strictly forward: every single sunnah logged has to move the line,
      // or the control gives no feedback for the tap that was just made.
      expect(now).toBeGreaterThan(previous);
      previous = now;
    }
    expect(previous).toBe(1);
  });

  it('clamps rather than overshooting on nonsense input', () => {
    // Belt and braces against a corrupt store: no segment may exceed a full
    // side, or it would draw past the corner and over the dots.
    expect(ringSegments(4)).toEqual([1, 1, 1, 1]);
    expect(ringSegments(-1)).toEqual([0, 0, 0, 0]);
    // A non-finite fraction is not a big day, it is a broken read — draw
    // nothing rather than claiming a complete one.
    expect(ringSegments(Number.NaN)).toEqual([0, 0, 0, 0]);
    expect(ringSegments(Number.POSITIVE_INFINITY)).toEqual([0, 0, 0, 0]);
  });
});

describe('setSunnah', () => {
  it('merges rather than replaces, so a sibling field survives', () => {
    // The journal's own upsert rebuilds its object and loses the note on it.
    // This must not repeat that.
    const log = setSunnah({}, '2026-08-18', { qiyam: 4 });
    const next = setSunnah(log, '2026-08-18', { fajr: 1 }, 1_700_000_000_000);
    expect(next['2026-08-18']).toEqual({
      ...EMPTY_DAY,
      fajr: 1,
      qiyam: 4,
      at: 1_700_000_000_000,
      // written by a build that knows Duha
      v: 2,
    });
  });

  it('keeps an emptied day as a dated tombstone, so clearing can be synced', () => {
    // This used to DELETE the day, and that is what made un-logging fail on
    // a paired device: the removal reached the merge as an absence, absence
    // read as "no opinion", and the peer's stale count won. A cleared day is
    // a fact and now says when it happened (reported 2026-08-26).
    const log = setSunnah({}, '2026-08-18', { fajr: 1 }, 1_000);
    expect(Object.keys(log)).toEqual(['2026-08-18']);

    const cleared = setSunnah(log, '2026-08-18', { fajr: 0 }, 2_000);
    expect(Object.keys(cleared)).toEqual(['2026-08-18']);
    expect(cleared['2026-08-18']).toEqual({ ...EMPTY_DAY, at: 2_000, v: 2 });
    // And it still reads as empty everywhere that asks.
    expect(isEmptyDay(cleared['2026-08-18'])).toBe(true);
    expect(sunnahCount(cleared['2026-08-18'])).toBe(0);
  });

  it('drops an emptied day that carries no timestamp, and expired tombstones', () => {
    // A zero day with no `at` says nothing at all — that is the old shape,
    // and storing it forever is what the original test rightly objected to.
    expect(
      coerceSunnahLog({ '2026-08-18': { ...EMPTY_DAY } })['2026-08-18'],
    ).toBeUndefined();

    // A tombstone is remembered for TOMBSTONE_TTL_DAYS and then pruned, so
    // the blob cannot grow without bound.
    const old = Date.now() - (TOMBSTONE_TTL_DAYS + 1) * 24 * 60 * 60 * 1000;
    expect(
      coerceSunnahLog({ '2026-08-18': { ...EMPTY_DAY, at: old } })['2026-08-18'],
    ).toBeUndefined();

    const fresh = Date.now() - 60 * 1000;
    expect(
      coerceSunnahLog({ '2026-08-18': { ...EMPTY_DAY, at: fresh } })['2026-08-18'],
    ).toEqual({ ...EMPTY_DAY, at: fresh });
  });

  it('never mutates the log it was given', () => {
    const log = setSunnah({}, '2026-08-18', { fajr: 1 });
    const snapshot = JSON.stringify(log);
    setSunnah(log, '2026-08-18', { witr: true });
    setSunnah(log, '2026-08-19', { isha: 1 });
    expect(JSON.stringify(log)).toBe(snapshot);
  });

  it('leaves other days alone', () => {
    let log: SunnahLog = {};
    log = setSunnah(log, '2026-08-17', { witr: true });
    log = setSunnah(log, '2026-08-18', { fajr: 1 });
    expect(dayAt(log, '2026-08-17').witr).toBe(true);
    expect(dayAt(log, '2026-08-18').fajr).toBe(1);
  });
});

describe('coerceSunnahLog', () => {
  it('survives anything that is not a log', () => {
    for (const junk of [null, undefined, 0, 'x', [], [1, 2]]) {
      expect(coerceSunnahLog(junk)).toEqual({});
    }
  });

  it('clamps a count above its prayer maximum instead of dropping the day', () => {
    const out = coerceSunnahLog({ '2026-08-18': { fajr: 9, dhuhr: 7, isha: -2 } });
    expect(out['2026-08-18']).toEqual({
      ...EMPTY_DAY,
      fajr: 1,
      dhuhr: 2,
      isha: 0,
      total: LEGACY_SUNNAH_TOTAL,
    });
  });

  it('keeps Qiyam uncapped — twenty rak’ah is not an error', () => {
    const out = coerceSunnahLog({ '2026-08-18': { qiyam: 20 } });
    expect(out['2026-08-18'].qiyam).toBe(20);
  });

  it('drops keys that are not dates, and days holding nothing', () => {
    const out = coerceSunnahLog({
      'not-a-date': { fajr: 1 },
      '2026-8-1': { fajr: 1 },
      '2026-08-18': { fajr: 0, witr: false, qiyam: 0 },
      '2026-08-19': { witr: true },
    });
    expect(Object.keys(out)).toEqual(['2026-08-19']);
  });

  it('round-trips a real log through JSON unchanged', () => {
    let log: SunnahLog = {};
    log = setSunnah(log, '2026-08-18', { ...full, qiyam: 3 });
    log = setSunnah(log, '2026-08-17', { dhuhr: 1 });
    expect(coerceSunnahLog(JSON.parse(JSON.stringify(log)))).toEqual(log);
  });

  it('never produces a day that reads as more than complete', () => {
    // 200 random blobs, including impossible ones — the fraction must stay
    // inside 0…1 for every one of them, because it drives a drawn ring.
    let seed = 20260818;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let i = 0; i < 200; i++) {
      const blob = {
        '2026-08-18': {
          fajr: rand(9) - 2,
          dhuhr: rand(9) - 2,
          maghrib: rand(9) - 2,
          isha: rand(9) - 2,
          witr: rand(2) === 1,
          qiyam: rand(40) - 5,
        },
      };
      const day = dayAt(coerceSunnahLog(blob), '2026-08-18');
      const f = sunnahFraction(day);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(1);
      for (const side of ringSegments(f)) {
        expect(side).toBeGreaterThanOrEqual(0);
        expect(side).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('the sunnah streak', () => {
  const NOW = new Date(2026, 7, 18, 9, 0, 0); // 18 Aug 2026, morning
  const complete = (log: SunnahLog, date: string) => setSunnah(log, date, full);

  it('is zero with nothing logged', () => {
    expect(computeSunnahStreak({}, NOW)).toBe(0);
  });

  it('counts consecutive complete days ending today', () => {
    let log: SunnahLog = {};
    for (const d of ['2026-08-16', '2026-08-17', '2026-08-18']) log = complete(log, d);
    expect(computeSunnahStreak(log, NOW)).toBe(3);
  });

  it('does NOT reset to zero just because today is unfinished', () => {
    // The whole reason this streak does not copy the prayer streak next door:
    // that one counts back from today and so reads "0 days" every morning.
    let log: SunnahLog = {};
    for (const d of ['2026-08-15', '2026-08-16', '2026-08-17']) log = complete(log, d);
    expect(computeSunnahStreak(log, NOW)).toBe(3);
    // Half of today changes nothing yet.
    log = setSunnah(log, '2026-08-18', { fajr: 1, dhuhr: 2 });
    expect(computeSunnahStreak(log, NOW)).toBe(3);
    // Finishing today extends it.
    log = complete(log, '2026-08-18');
    expect(computeSunnahStreak(log, NOW)).toBe(4);
  });

  it('breaks on a gap, and counts only the run nearest today', () => {
    let log: SunnahLog = {};
    for (const d of ['2026-08-10', '2026-08-11', '2026-08-12']) log = complete(log, d);
    for (const d of ['2026-08-16', '2026-08-17']) log = complete(log, d);
    expect(computeSunnahStreak(log, NOW)).toBe(2);
  });

  it('breaks on a day that is one short of complete', () => {
    let log: SunnahLog = {};
    log = complete(log, '2026-08-15');
    log = setSunnah(log, '2026-08-16', { ...full, witr: false });
    log = complete(log, '2026-08-17');
    expect(computeSunnahStreak(log, NOW)).toBe(1);
  });

  it('is not extended by Qiyam alone', () => {
    let log: SunnahLog = {};
    log = complete(log, '2026-08-17');
    log = setSunnah(log, '2026-08-16', { qiyam: 12 });
    expect(computeSunnahStreak(log, NOW)).toBe(1);
  });

  it('survives a month boundary', () => {
    const sept = new Date(2026, 8, 1, 9, 0, 0);
    let log: SunnahLog = {};
    for (const d of ['2026-08-30', '2026-08-31']) log = complete(log, d);
    expect(computeSunnahStreak(log, sept)).toBe(2);
  });

  it('is bounded — a clock that says 1970 cannot hang it', () => {
    let log: SunnahLog = {};
    for (let i = 0; i < 400; i++) {
      const d = new Date(2026, 7, 18);
      d.setDate(d.getDate() - i);
      log = complete(
        log,
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate(),
        ).padStart(2, '0')}`,
      );
    }
    expect(computeSunnahStreak(log, NOW)).toBeLessThanOrEqual(366);
  });
});

describe('qiyamDays', () => {
  it('names only the days that hold any', () => {
    let log: SunnahLog = {};
    log = setSunnah(log, '2026-08-17', { qiyam: 1 });
    log = setSunnah(log, '2026-08-18', { fajr: 1 });
    expect(qiyamDays(log)).toEqual(new Set(['2026-08-17']));
  });
});

describe('un-logging survives a paired device', () => {
  // The reported bug, at the layer it actually happened. Everything below
  // the merge was already correct and already tested; the merge was where a
  // removal turned back into a count.
  //
  const { mergeSunnah } = require('../src/sync/merge');

  it('a cleared day is not resurrected by a peer that still remembers it', () => {
    const day = '2026-08-18';
    // The peer synced while it was logged, and still holds that.
    const peer: SunnahLog = { [day]: { ...EMPTY_DAY, fajr: 1, at: 1_000 } };
    // This device logged it, then cleared it a minute later.
    const local = setSunnah(
      setSunnah({}, day, { fajr: 1 }, 1_000),
      day,
      { fajr: 0 },
      2_000,
    );

    const merged = mergeSunnah(local, peer);
    expect(merged[day].fajr).toBe(0);
    expect(isEmptyDay(merged[day])).toBe(true);
  });

  it('and the merge is stable, so the next round does not undo it either', () => {
    // Sync runs on every foreground. A fix that only holds for one round is
    // not a fix — this is the shape of the original complaint, where it came
    // back "some time later".
    const day = '2026-08-18';
    const peer: SunnahLog = { [day]: { ...EMPTY_DAY, fajr: 1, at: 1_000 } };
    let local = setSunnah({}, day, { fajr: 0 }, 2_000);
    for (let round = 0; round < 5; round++) {
      local = mergeSunnah(local, peer);
    }
    expect(local[day].fajr).toBe(0);
  });

  it('a peer that logged it AFTER the clearing still wins', () => {
    // Newest fact wins in both directions — this is last-write-wins, not
    // "removal always beats everything", which would lose a real later log.
    const day = '2026-08-18';
    const local = setSunnah({}, day, { fajr: 0 }, 2_000);
    const peer: SunnahLog = { [day]: { ...EMPTY_DAY, fajr: 1, at: 3_000 } };
    expect(mergeSunnah(local, peer)[day].fajr).toBe(1);
  });

  it('falls back to the fuller record when neither side is dated', () => {
    // Old builds write days with no `at`. Guessing in favour of one of them
    // could delete a day nobody meant to touch, so the old rule stands.
    const day = '2026-08-18';
    const oldLocal: SunnahLog = { [day]: { ...EMPTY_DAY, fajr: 0 } };
    const oldPeer: SunnahLog = { [day]: { ...EMPTY_DAY, fajr: 1 } };
    expect(mergeSunnah(oldLocal, oldPeer)[day].fajr).toBe(1);
  });

  it('a mixed pair keeps the stamp, so the day joins dated merges next time', () => {
    const day = '2026-08-18';
    const undated: SunnahLog = { [day]: { ...EMPTY_DAY, dhuhr: 1 } };
    const dated: SunnahLog = { [day]: { ...EMPTY_DAY, dhuhr: 2, at: 5_000 } };
    const merged = mergeSunnah(undated, dated);
    expect(merged[day].dhuhr).toBe(2);
    expect(merged[day].at).toBe(5_000);
  });
});

describe('issue #73: ʿIshāʾ carries one sunnah muʾakkadah', () => {
  it('reads a day stored with isha: 2 as complete, not as more than complete', () => {
    const day = dayAt(
      coerceSunnahLog({ '2026-08-18': { ...full, isha: 2 } }),
      '2026-08-18',
    );
    expect(day.isha).toBe(1);
    expect(sunnahCount(day)).toBe(SUNNAH_TOTAL);
  });

  it('cycles the ʿIshāʾ tile between logged and cleared', () => {
    expect(cycleSunnah(0, SUNNAH_UNITS.Isha)).toBe(1);
    expect(cycleSunnah(1, SUNNAH_UNITS.Isha)).toBe(0);
  });
});

describe('Duha and pre-Duha legacy scoring', () => {
  it('preserves 6-unit scoring for past days written before Duha existed', () => {
    // Stored by an older build: no `duha`, no `total`.
    const coerced = coerceSunnahLog({
      '2026-08-16': { fajr: 1, dhuhr: 2, maghrib: 1, isha: 1, witr: true, qiyam: 0 },
      '2026-08-17': { fajr: 1, dhuhr: 2, maghrib: 1, isha: 1, witr: true, qiyam: 0 },
    });
    const prev = dayAt(coerced, '2026-08-17');
    expect(sunnahTotal(prev)).toBe(LEGACY_SUNNAH_TOTAL);
    expect(sunnahCount(prev)).toBe(6);
    expect(sunnahFraction(prev)).toBe(1);
    expect(isSunnahComplete(prev)).toBe(true);

    // Adding a new 7-unit day today continues the streak seamlessly.
    const withToday = setSunnah(coerced, '2026-08-18', full, 1_000);
    expect(sunnahTotal(dayAt(withToday, '2026-08-18'))).toBe(SUNNAH_TOTAL);
    expect(computeSunnahStreak(withToday, new Date(2026, 7, 18, 22, 0))).toBe(3);
  });

  it('scores new days out of 7 so Duha is needed for a full day', () => {
    const log = setSunnah({}, '2026-08-18', {
      fajr: 1, dhuhr: 2, maghrib: 1, isha: 1, witr: true, duha: false,
    }, 1_000);
    const day = dayAt(log, '2026-08-18');
    expect(sunnahTotal(day)).toBe(7);
    expect(sunnahCount(day)).toBe(6);
    expect(isSunnahComplete(day)).toBe(false);

    const completed = setSunnah(log, '2026-08-18', { duha: true }, 2_000);
    expect(sunnahCount(dayAt(completed, '2026-08-18'))).toBe(7);
    expect(isSunnahComplete(dayAt(completed, '2026-08-18'))).toBe(true);
  });

  it('locks Duha until Ishraq (earliest rule when Ishraq is off, selected rule when on)', () => {
    const times = { Fajr: '05:00', Sunrise: '06:30', Dhuhr: '12:30', Asr: '15:45', Maghrib: '18:30', Isha: '20:00' };
    // Ishraq off -> earliest rule (minutes15 -> 06:45).
    expect(isDuhaUpcoming(times, new Date(2026, 7, 18, 6, 44), true, false, 'altitude5', null)).toBe(true);
    expect(isDuhaUpcoming(times, new Date(2026, 7, 18, 6, 45), true, false, 'altitude5', null)).toBe(false);
    // Ishraq on with minutes20 -> 06:50.
    expect(isDuhaUpcoming(times, new Date(2026, 7, 18, 6, 49), true, true, 'minutes20', null)).toBe(true);
    expect(isDuhaUpcoming(times, new Date(2026, 7, 18, 6, 50), true, true, 'minutes20', null)).toBe(false);
    // Past days are never locked.
    expect(isDuhaUpcoming(times, new Date(2026, 7, 18, 5, 30), false, true, 'minutes20', null)).toBe(false);
  });

  it('syncs Duha across devices: newer clear wins, and an older pre-Duha build cannot erase Duha', () => {
    const day = '2026-08-18';
    const logged = setSunnah({}, day, { fajr: 1, duha: true }, 2_000);
    const cleared = setSunnah(logged, day, { duha: false }, 3_000);
    // Two updated devices: newer clear wins.
    expect(mergeSunnah(logged, cleared)[day].duha).toBe(false);
    expect(mergeSunnah(cleared, logged)[day].duha).toBe(false);

    // An older pre-Duha build touching Dhuhr later in the day must not wipe Duha.
    const fromOldBuild = coerceSunnahLog({
      [day]: { fajr: 1, dhuhr: 1, maghrib: 0, isha: 0, witr: false, qiyam: 0, at: 4_000 },
    });
    expect(fromOldBuild[day].total).toBe(LEGACY_SUNNAH_TOTAL);
    const merged = mergeSunnah(logged, fromOldBuild);
    expect(merged[day].duha).toBe(true);
    expect(merged[day].dhuhr).toBe(1);
    expect(sunnahTotal(merged[day])).toBe(SUNNAH_TOTAL);
  });

  it('survives a Duha mis-tap and undo on a pre-Duha 6/6 day without breaking its score', () => {
    const legacy = coerceSunnahLog({
      '2026-08-17': { fajr: 1, dhuhr: 2, maghrib: 1, isha: 1, witr: true, qiyam: 0 },
    });
    const mistapped = setSunnah(legacy, '2026-08-17', { duha: true }, 1_000);
    expect(sunnahCount(dayAt(mistapped, '2026-08-17'))).toBe(7);
    expect(sunnahTotal(dayAt(mistapped, '2026-08-17'))).toBe(7);

    const undone = setSunnah(mistapped, '2026-08-17', { duha: false }, 2_000);
    expect(sunnahCount(dayAt(undone, '2026-08-17'))).toBe(6);
    expect(sunnahTotal(dayAt(undone, '2026-08-17'))).toBe(LEGACY_SUNNAH_TOTAL);
    expect(isSunnahComplete(dayAt(undone, '2026-08-17'))).toBe(true);
  });

  it('a Duha cleared on purpose on a pre-Duha day stays cleared across devices', () => {
    const day = '2026-08-17';
    const legacy = coerceSunnahLog({
      [day]: { fajr: 1, dhuhr: 2, maghrib: 1, isha: 1, witr: true, qiyam: 0, at: 500 },
    });
    // Device A logs Duha on the old day; device B receives it.
    const onA = setSunnah(legacy, day, { duha: true }, 1_000);
    const onB = coerceSunnahLog(JSON.parse(JSON.stringify(onA)));
    // A undoes it: the day keeps its legacy total of 6, and Duha is off.
    const undone = setSunnah(onA, day, { duha: false }, 2_000);
    const sent = coerceSunnahLog(JSON.parse(JSON.stringify(undone)));
    expect(sent[day].total).toBe(LEGACY_SUNNAH_TOTAL);
    expect(mergeSunnah(onB, sent)[day].duha).toBe(false);
    expect(mergeSunnah(sent, onB)[day].duha).toBe(false);
    expect(isSunnahComplete(mergeSunnah(onB, sent)[day])).toBe(true);
  });

  it('falls back to earliest Ishraq (15 min) when altitude5 never occurs in winter', () => {
    // High-latitude winter (Stockholm Dec 21, 59.33° N): sun peaks ~7°, try Arctic 68° N where sun stays < 5°.
    const times = { Fajr: '08:00', Sunrise: '10:30', Dhuhr: '12:00', Asr: '12:30', Maghrib: '13:30', Isha: '16:00' };
    const arctic = { latitude: 68.0, longitude: 18.0 };
    expect(isDuhaUpcoming(times, new Date(2026, 11, 21, 10, 44), true, true, 'altitude5', arctic)).toBe(true);
    expect(isDuhaUpcoming(times, new Date(2026, 11, 21, 10, 45), true, true, 'altitude5', arctic)).toBe(false);
  });
});

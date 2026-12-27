/**
 * A zone's offset is kept by the day (`utils/zoneClock.ts`): held here to the
 * engine's own answer, in every zone there is, round every change of clocks.
 */
import { civilInZone, instantOnZoneClock, zoneOffsetMinutes } from '../src/utils/zoneClock';

const HOUR = 3_600_000;
const asked = new Map<string, Intl.DateTimeFormat>();
function engine(zone: string, t: number): { y: number; m: number; d: number; h: number; min: number } {
  let f = asked.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    asked.set(zone, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(t)).map(x => [x.type, Number(x.value)]));
  return { y: p.year!, m: p.month!, d: p.day!, h: p.hour! % 24, min: p.minute! };
}
const offsetOf = (zone: string, t: number) => {
  const c = engine(zone, t);
  return Math.round((Date.UTC(c.y, c.m - 1, c.d, c.h, c.min) - Math.floor(t / 60_000) * 60_000) / 60_000);
};

const ZONES = (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone');

it('is the engine\u2019s offset in every zone, each half hour of the days its clock changes', () => {
  expect(ZONES.length).toBeGreaterThan(300);
  const wrong: string[] = [];
  let changes = 0;
  for (const zone of ZONES) {
    let before = offsetOf(zone, Date.UTC(2026, 0, 1));
    for (let day = Date.UTC(2026, 0, 2); day <= Date.UTC(2027, 0, 1); day += 24 * HOUR) {
      const now = offsetOf(zone, day);
      if (now !== before) {
        changes++;
        for (let t = day - 26 * HOUR; t <= day + 26 * HOUR; t += HOUR / 2) {
          if (zoneOffsetMinutes(zone, new Date(t)) !== offsetOf(zone, t)) wrong.push(`${zone} ${new Date(t).toISOString()}`);
          const c = civilInZone(new Date(t), zone, true);
          if (JSON.stringify(c) !== JSON.stringify(engine(zone, t))) wrong.push(`${zone} civil ${new Date(t).toISOString()}`);
        }
      }
      before = now;
    }
  }
  expect(changes).toBeGreaterThan(200);
  expect(wrong.slice(0, 5)).toEqual([]);
});

it('reads a clock time back to its instant across a change, and on a plain day', () => {
  // Stockholm goes on at 02:00 on 29 March 2026: 02:30 is past the gap, 03:30 is summer time.
  expect(instantOnZoneClock('Europe/Stockholm', 2026, 2, 29, 1, 30)?.toISOString()).toBe('2026-03-29T00:30:00.000Z');
  expect(instantOnZoneClock('Europe/Stockholm', 2026, 2, 29, 3, 30)?.toISOString()).toBe('2026-03-29T01:30:00.000Z');
  // And back on 25 October: 02:30 comes twice, and is the first.
  expect(instantOnZoneClock('Europe/Stockholm', 2026, 9, 25, 2, 30)?.toISOString()).toBe('2026-10-25T00:30:00.000Z');
  expect(instantOnZoneClock('Asia/Jakarta', 2026, 11, 27, 4, 12)?.toISOString()).toBe('2026-12-26T21:12:00.000Z');
});

it('asks the engine twice for a day, however many times are read on it', () => {
  const spy = jest.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts');
  try {
    for (let m = 0; m < 24 * 60; m += 7) zoneOffsetMinutes('Pacific/Auckland', new Date(Date.UTC(2031, 5, 10, 0, m)));
    expect(spy.mock.calls.length).toBeLessThanOrEqual(2);
  } finally {
    spy.mockRestore();
  }
});

it('says nothing of an unknown zone, or of no instant', () => {
  expect(zoneOffsetMinutes('Not/AZone', new Date())).toBeNull();
  expect(zoneOffsetMinutes('Europe/Stockholm', new Date(NaN))).toBeNull();
  expect(civilInZone(new Date(), 'Not/AZone')).toBeNull();
});

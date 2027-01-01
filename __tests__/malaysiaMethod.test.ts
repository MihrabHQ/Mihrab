/**
 * Malaysia — JAKIM's zone times (`malaysiaMethod.ts`), held against the
 * e-Solat tables in `data/prayer-times/malaysia`, and used past the window.
 */
import fs from 'fs';
import path from 'path';
import { jakimTimes } from '../src/providers/malaysiaMethod';
import { computeLocalAdhanInstants } from '../src/providers/localAdhan';
import { JAKIM_ZONES } from '../tools/national-tables/jakim-zones';

const dir = path.join(__dirname, '..', 'data', 'prayer-times', 'malaysia', 'v1', 'cities');
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

describe('JAKIM’s zone times', () => {
  it('give the printed minute for most of the tables — 92% in the leanest month — and all but a summit’s Maghrib within one', () => {
    let same = 0;
    let total = 0;
    let within1 = 0;
    for (const { id: zone } of JAKIM_ZONES) {
      const file = path.join(dir, `${zone}.json`);
      if (!fs.existsSync(file)) continue;
      const days = JSON.parse(fs.readFileSync(file, 'utf8')).days as Record<string, string[]>;
      for (const [key, row] of Object.entries(days)) {
        const [y, m, d] = key.split('-').map(Number);
        const t = jakimTimes(zone, y, m - 1, d)!;
        [t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha].forEach((x, i) => {
          const ours = (((Math.round(x.getTime() / 60_000) + 480) % 1440) + 1440) % 1440;
          let diff = Math.abs(ours - toMin(row[i + 1]));
          if (diff > 720) diff = 1440 - diff;
          total++;
          if (diff === 0) same++;
          if (diff <= 1) within1++;
        });
      }
    }
    // The table is a rolling window: the national-tables job drops days that
    // have passed and e-Solat publishes a year at a time, so it shrinks toward
    // each year's end. At least one day of every zone, whatever is held.
    expect(total).toBeGreaterThanOrEqual(59 * 6);
    // And what it holds decides the figure: by the end of November the
    // window is December alone, where the printed minute is met less often
    // than over a year (2026-11-30: 95.0% for the last days of November,
    // 92.6–93.9% for each third of December, 93.7% together) — the same
    // calculation, a different month. 94% stopped this test, and with it
    // every push to main, on the day November's last week left the window.
    // The year's figure is the weekly method check's to hold
    // (data/methods/certification.json); this one guards against a break.
    expect(same / total).toBeGreaterThan(0.92);
    // Gunung Kinabalu's Maghrib is printed eight or nine minutes late on 31
    // days (tools/verify-methods/accepted.json), all of them in December:
    // one prayer of one zone in fifty-nine, 0.28% of a window that is
    // December alone. Everything else within one.
    expect(within1 / total).toBeGreaterThan(0.997);
  });

  it('gives Kedah’s zones KDH01’s minute and whole ones over it, which change with the Hijri month alone', () => {
    const over = (zone: number, m: number, d: number) => {
      const a = jakimTimes(zone, 2028, m, d)!, b = jakimTimes(5, 2028, m, d)!;
      return (['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map(k => (a[k].getTime() - b[k].getTime()) / 60_000);
    };
    // Padang Terap and Sik: the same all year
    expect(over(7, 0, 15)).toEqual([-1, -2, -1, -1, -1, -1]);
    expect(over(7, 6, 15)).toEqual([-1, -2, -1, -1, -1, -1]);
    // Baling: Ramadan 1449 begins on 28 January 2028; its first and last days are the same, and the year has more than one set
    expect(over(8, 1, 24)).toEqual(over(8, 0, 30));
    expect(new Set(Array.from({ length: 12 }, (_, m) => over(8, m, 15).join())).size).toBeGreaterThan(4);
    // and a reader's second Asr is later than the first there too
    expect(jakimTimes(8, 2028, 2, 20, 2)!.asr.getTime()).toBeGreaterThan(jakimTimes(8, 2028, 2, 20)!.asr.getTime() + 40 * 60_000);
  });

  it('is what method 17 computes for a zone', () => {
    const at = computeLocalAdhanInstants({ latitude: 3.14, longitude: 101.69, date: new Date(2027, 0, 15), calculationMethod: 17, school: 0, jakimZone: 58 });
    const z = jakimTimes(58, 2027, 0, 15)!;
    expect(at.fajr.getTime()).toBe(z.fajr.getTime());
    expect(at.isha.getTime()).toBe(z.isha.getTime());
  });
});

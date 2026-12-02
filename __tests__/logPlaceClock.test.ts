/**
 * The Log compares a day's times with "now" on the PHONE's clock.
 *
 * With a place set by hand in another zone the times are that place's wall
 * clock, and the Log greyed out a prayer that had already begun there
 * ("Not yet — its time has not come"): Istanbul's Dhuhr at 12:58 against a
 * phone in Stockholm at 11:05. Found on a device, 2026-12-02.
 */
import * as fs from 'fs';
import * as path from 'path';
import { upcomingPrayers } from '../src/journal/upcoming';
import { onDeviceClock } from '../src/utils/prayerTimes';
import type { TimingsMap } from '../src/types/prayer';

const LOG = fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', 'LogScreen.tsx'), 'utf8');
const pad = (n: number) => String(n).padStart(2, '0');

/** Wall clock in `zone` at `at`, as minutes of its day. */
function minutesIn(zone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const get = (t: string) => Number(parts.find(p => p.type === t)?.value);
  return get('hour') * 60 + get('minute');
}

describe('the Log reads a place’s times on the phone’s clock', () => {
  // A zone no test runner is in, half a day from most of them.
  const ZONE = 'Pacific/Kiritimati';
  const now = new Date(2027, 1, 16, 11, 5);
  const there = minutesIn(ZONE, now);
  // Dhuhr began there ten minutes ago; Asr is two hours off.
  const at = (m: number) => `${pad(Math.floor((((m % 1440) + 1440) % 1440) / 60))}:${pad((((m % 1440) + 1440) % 1440) % 60)}`;
  const place = { Fajr: at(there - 400), Dhuhr: at(there - 10), Asr: at(there + 120), Maghrib: at(there + 300), Isha: at(there + 400) } as unknown as TimingsMap;

  it('a prayer that has begun there is not "not yet" here', () => {
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const onPhone = onDeviceClock(place, base, ZONE);
    expect(upcomingPrayers(['Dhuhr'], onPhone, now, true).has('Dhuhr')).toBe(false);
  });

  it('on the phone’s own zone nothing changes: the same object comes back', () => {
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    expect(onDeviceClock(place, base, 'device')).toBe(place);
    expect(onDeviceClock(place, base, undefined)).toBe(place);
  });

  it('the Log uses those for every comparison with now, and shows the place’s own', () => {
    expect(LOG).toMatch(/onDeviceClock\(state\.today, state\.baseDate, state\.clock\)/);
    expect(LOG).toMatch(/upcomingPrayers\(PRAYERS, isToday \? todayOnPhoneClock : dayTimes, new Date\(\), isToday\)/);
    expect(LOG).toMatch(/const todayTimes = todayOnPhoneClock;/);
    expect(LOG).toMatch(/const todayTimesForJam = todayOnPhoneClock;/);
    expect(LOG).toMatch(/const time = dayTimes\?\.\[prayer\];/);
  });
});

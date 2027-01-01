/**
 * Today as it was last shown, for a later launch of the same day.
 *
 * The first render of a launch had no times: it drew the page without them,
 * the week was read and worked out again, and the page was drawn a second
 * time. On every launch of a day but its first the answer is the one already
 * given, so it is kept, and the first render has it.
 *
 * IT IS NEVER THE LAST WORD. It is taken only where everything that decides a
 * time is what it was — the date, the zone and its offset now and in a week,
 * the place, the source, the method's revision, the correction list and the
 * pack in force (`cacheKey`), the reader's own adjustments, the build — and the
 * ordinary load follows once the page is drawn, and puts right whatever it
 * finds different (usePrayerDay). Anything that does not match, or does not
 * read as times, is no kept day at all.
 *
 * The place is not written down: the settings hold it encrypted, so here it is
 * only in the print. A print of a place can be guessed back to it with enough
 * tries, so it is kept on Android alone, where the launch's store is in no
 * backup (res/xml/backup_rules.xml); on Apple platforms the store goes into
 * one, and no launch there reads a kept day.
 */
import { Platform } from 'react-native';
import { getInstalledAppVersionLabel } from '../appVersion';
import { LAUNCH_KEYS, launchKeep, launchReadNow } from '../boot/launchReads';
import { cacheKey } from '../prayer/prayerCacheSlots';
import { pendingTimezoneShift } from '../prayer/timezoneShift';
import { deviceClockSkewSeconds } from '../providers/clockSkew';
import { getEffectiveDataProvider } from '../settings/effectiveProvider';
import type { PrayerAppSettings } from '../settings/types';
import type { TimingsMap } from '../types/prayer';
import { formatLocalDate } from '../utils/date';
import { addDays, startOfLocalDay } from '../utils/prayerTimes';
import { print53 } from '../utils/print53';
import { deviceZone } from '../utils/zoneClock';
import type { PrayerDayState } from './prayerDayState';

export type ReadyDay = Extract<PrayerDayState, { phase: 'ready' }>;
type Kept = { print: string; clock?: string; week: TimingsMap[]; past: TimingsMap[] };

/** Where the settings say the reader is, or null: no place, no kept day. */
function placeOf(s: PrayerAppSettings): { latitude: number; longitude: number; auto: boolean } | null {
  if (!s.locationOnboardingComplete) return null;
  const auto = s.locationMode !== 'manual';
  const latitude = auto ? s.lastFetchedLatitude : s.manualLatitude;
  const longitude = auto ? s.lastFetchedLongitude : s.manualLongitude;
  if (latitude == null || longitude == null || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude, auto };
}

function printOf(s: PrayerAppSettings, at: { latitude: number; longitude: number }, now: Date): string {
  const provider = getEffectiveDataProvider(s.dataProviderAuto, s.dataProvider, at, s.calculationMethod);
  return `${formatLocalDate(now)}.${print53(
    JSON.stringify([
      getInstalledAppVersionLabel(),
      deviceZone(),
      now.getTimezoneOffset(),
      addDays(now, 7).getTimezoneOffset(),
      Math.round(deviceClockSkewSeconds(now.getTime()) / 60),
      at.latitude,
      at.longitude,
      cacheKey({ provider, latitude: at.latitude, longitude: at.longitude, calculationMethod: s.calculationMethod, school: s.school }),
      s.highLatitudeRule,
      s.customFajrAngle,
      s.customIshaAngle,
      s.alatauUsualMargin,
      s.prayerOffsets,
      s.imsakRule,
    ]),
  )}`;
}

const CLOCK = /^\d{1,2}:\d{2}/;
const isDays = (v: unknown): v is TimingsMap[] =>
  Array.isArray(v) && v.every(d => typeof d === 'object' && d != null && ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].every(k => CLOCK.test(String((d as TimingsMap)[k]))));

/** Today, ready, as these settings would have it; null where it has to be worked out. */
export function keptDay(settings: PrayerAppSettings, now: Date = new Date()): ReadyDay | null {
  if (Platform.OS !== 'android') return null;
  try {
    const at = placeOf(settings);
    // The clocks changed under the reader: the notice belongs to the load that finds it.
    if (!at || pendingTimezoneShift()) return null;
    const raw = launchReadNow(LAUNCH_KEYS.day);
    if (!raw?.includes(formatLocalDate(now))) return null;
    const kept = JSON.parse(raw) as Kept;
    if (kept.print !== printOf(settings, at, now) || !isDays(kept.week) || !isDays(kept.past)) return null;
    const [today, tomorrow] = kept.week;
    if (!today) return null;
    return {
      phase: 'ready',
      latitude: at.latitude,
      longitude: at.longitude,
      cityName: at.auto ? settings.autoLocationLabel || undefined : undefined,
      baseDate: startOfLocalDay(now),
      ...(typeof kept.clock === 'string' ? { clock: kept.clock } : {}),
      today,
      tomorrow,
      week: kept.week,
      widgetWeek: kept.week,
      past: kept.past,
      backgroundRefreshing: false,
      fromAuto: at.auto,
      timezoneShift: null,
    };
  } catch {
    return null;
  }
}

let last = '';

/** Keep a settled day for the next launch. `day` is what the ordinary load answered. */
export function keepDay(settings: PrayerAppSettings, day: ReadyDay, now: Date = new Date()): void {
  if (Platform.OS !== 'android') return;
  try {
    const at = placeOf(settings);
    if (!at || day.provisional || day.usingLocalFallback || day.timezoneShift) return;
    // The day of the place the settings name, and of this date: a load for another is not this one's.
    if (day.latitude !== at.latitude || day.longitude !== at.longitude) return;
    if (day.baseDate.getTime() !== startOfLocalDay(now).getTime()) return;
    const kept: Kept = { print: printOf(settings, at, now), clock: day.clock, week: day.week, past: day.past ?? [] };
    const next = JSON.stringify(kept);
    if (next === last) return;
    last = next;
    launchKeep(LAUNCH_KEYS.day, next);
  } catch {
    // Then the next launch works it out.
  }
}

/** Whether a load's answer is what is on screen already, but for what the load itself reports. */
export function sameDay(shown: PrayerDayState, next: ReadyDay): boolean {
  if (shown.phase !== 'ready' || next.timezoneShift) return false;
  const of = (d: ReadyDay) =>
    JSON.stringify([d.latitude, d.longitude, d.cityName, d.baseDate.getTime(), d.clock, d.week, d.past, !!d.fromAuto, !!d.provisional, !!d.usingLocalFallback, !!d.backgroundRefreshing, d.timezoneShift ?? null]);
  return of(shown) === of(next);
}

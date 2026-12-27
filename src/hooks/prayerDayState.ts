/**
 * What `usePrayerDay` answers with, and the plain sums it makes it from.
 */
import { type PrayerDay } from '../prayer/prayerStorage';
import { computeLocalAdhanTimes } from '../providers/localAdhan';
import { computeNamazvaktiMethodTimes } from '../providers/namazvakti';
import { type TimezoneShift } from '../prayer/timezoneShift';
import type { PrayerAppSettings, PrayerDataProviderId } from '../settings/types';
import type { TimingsMap } from '../types/prayer';
import { addDays, DEVICE_CLOCK, onClock, readZone } from '../utils/prayerTimes';
import { coordsChangedSignificantly } from '../utils/coords';
import { applyOffsets, type PrayerOffsetMinutes } from '../settings/prayerOffsets';
import { applyImsakRule, type ImsakRule } from '../providers/imsak';
import { injectNightTimes } from '../utils/nightTimes';

/** How many consecutive days (today + N-1 more) to fetch and expose. */
export const WEEK_DAYS = 7;

export type PrayerDayState =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'permission_denied' }
  | { phase: 'location_error'; message: string }
  /**
   * GPS failed AND we have no previously-saved location to fall back to —
   * surface a manual-entry CTA so the user can type a city or coordinates.
   * Added 2026-05-04 (#125): we used to silently fall through to on-device
   * adhan calculation here, but with no coords there is nothing to calculate
   * from. The user must provide a location.
   */
  /** `reason`: the phone's Location is off, or it has nothing to find a position with. */
  | { phase: 'manual_required'; message: string; reason?: 'off' | 'none' }
  | { phase: 'api_error'; message: string }
  | {
      phase: 'ready';
      latitude: number;
      longitude: number;
      /** Reverse-geocoded city name for the active location (automatic mode).
       *  Undefined in manual mode or before geocoding resolves. Surfaced on
       *  the location chip so automatic mode names the city. */
      cityName?: string;
      /**
       * Start of the LOCAL calendar day `week[0]` was fetched for (v2.7.38).
       * Consumers that place the HH:MM timings on absolute dates (the
       * notification scheduler above all) MUST anchor to this — not to
       * "now" — or a sync that runs after midnight with stale state pins
       * yesterday's clock times onto today's date (the 1–2 min-early
       * adhan + duplicate-alert bug).
       */
      baseDate: Date;
      /**
       * The clock every day below is written on — an IANA zone, or absent
       * for the phone's (`DEVICE_CLOCK`). A saved place in another zone
       * whose source writes it on its own clock (its authority's table,
       * AlAdhan) is on that zone's; everything that turns these times into
       * instants reads them on it (`combineLocalDateAndTime`), and what
       * cannot be told — the widget, the Live Activity, the alert schedule —
       * is handed them rewritten on the phone's (`daysOnDeviceClock`).
       */
      clock?: string;
      /** Convenience alias for week[0]. */
      today: TimingsMap;
      /** Convenience alias for week[1] (may be undefined). */
      tomorrow?: TimingsMap;
      /**
       * Consecutive days starting from today (index 0 = today, 1 = tomorrow …).
       * Always has at least one entry. Stops at the first day that could not be
       * fetched so callers can rely on the array being gapless.
       */
      week: TimingsMap[];
      /**
       * The same schedule, reaching `WIDGET_WINDOW_DAYS` ahead instead of
       * `WEEK_DAYS`, for the widget alone.
       *
       * Separate from `week` because the two are answering different
       * questions. `week` is what the day carousel can swipe through, and
       * seven is a deliberate size there. The widget's copy has to outlast
       * the gaps between app launches, which on a desktop can be weeks, so it
       * takes everything the cache can give it. Never shorter than `week`.
       */
      widgetWeek: TimingsMap[];
      /**
       * The days BEFORE today, nearest first — `past[0]` is yesterday — as
       * far back as the cache reaches, at most `PAST_DAYS`. Gapless, like
       * `week`. The Today card turns back through these; nothing else
       * reads them. Absent on a state written before this field existed.
       */
      past?: TimingsMap[];
      /** True when showing on-device fallback times because the network/provider failed. */
      usingLocalFallback?: boolean;
      /**
       * True while a silent background operation is in flight:
       *  - fetching data for a newly detected location, OR
       *  - filling gaps in the local cache after showing today's times.
       * The displayed times are always valid; this flag just drives a subtle
       * loading indicator so the user knows a refresh is happening.
       */
      backgroundRefreshing?: boolean;
      /**
       * True while the times on screen were computed on the device to fill
       * the moment between a location change and the provider's answer.
       * They are a valid display but NOT a settled answer: nothing that
       * writes them out — the alarm schedule, the widget, the Live Activity,
       * the reminder gates — may run on them, or the provider's times a
       * beat later would be gated out as "already done". Cleared by the
       * state the provider (or the offline fallback) publishes.
       */
      provisional?: boolean;
      /**
       * True when this load is a GPS-resolved (automatic-mode) location, as
       * opposed to a manual one. The one thing that reads it — HomeScreen's
       * persist-last-fix effect — must trust the LOAD's own source, not the
       * live `locationMode`: on a manual→automatic switch the mode flips a
       * render before this state catches up, and keying off the mode wrote
       * the manual city into the last-GPS-fix slot for that one frame.
       */
      fromAuto?: boolean;
      /**
       * The clocks changed under this reader, and these times are the
       * answer under the new rule — issue #56.
       *
       * Set on the load that noticed a UTC-offset change and refreshed
       * because of it, so the Today card can say why every time on screen
       * has just moved by an hour. A prayer app that shifts Fajr silently
       * is asking to be distrusted at exactly the moment it has become
       * right.
       *
       * Carried on the state rather than read from the module that
       * detected it, because this has to re-render the card, and because
       * it belongs to THIS answer: a load that did not come from a shift
       * clears it.
       */
      timezoneShift?: TimezoneShift | null;
    };

/**
 * The city to show for a refresh that carries no label of its own: the one
 * already shown, while the place is the same one. Moved to another place —
 * a saved location picked, a manual point typed — the old city is not this
 * place's: it went on reading "Stockholm" over Cape Town's times. Then
 * nothing, and the caller's own fallback (the saved place's name, the
 * coordinates) says where the times are for.
 */
export function cityKept(
  prev: { phase: string; latitude?: number; longitude?: number; cityName?: string },
  latitude: number,
  longitude: number,
  label: string | undefined,
): string | undefined {
  if (label) return label;
  if (prev.phase !== 'ready' || prev.latitude == null || prev.longitude == null) return undefined;
  return coordsChangedSignificantly(latitude, longitude, prev.latitude, prev.longitude) ? undefined : prev.cityName;
}

/**
 * Apply per-prayer offsets uniformly across a week of timings — task #22 +
 * follow-up #59. Applied at READ time (here, in the hook) rather than at
 * cache-write time so the cache stays raw: when the user changes an offset,
 * cached data is re-derived without a re-fetch, and a buggy offset only
 * affects the VIEW, never poisoning the stored data. No-op when there are
 * no offsets, so the original references pass through and downstream
 * memoisation stays cheap.
 */
export function applyOffsetsToWeek(
  week: TimingsMap[],
  offsets: PrayerOffsetMinutes | undefined,
  imsakRule: ImsakRule | undefined,
): TimingsMap[] {
  const noOffsets = !offsets || Object.keys(offsets).length === 0;
  // The user's Imsak (`providers/imsak.ts`) after the offsets, so it counts
  // back from the Fajr shown. 'source' leaves every day as it is.
  if (noOffsets && (imsakRule == null || imsakRule === 'source')) return week;
  return week.map(t =>
    applyImsakRule(noOffsets ? t : applyOffsets(t, offsets), imsakRule, offsets),
  );
}

/**
 * The clock a load's days are put on: today's — a saved place's own, where
 * its source writes it there, else the phone's. One clock for every day on
 * screen, so that the night times, the offsets and the carousel compare like
 * with like; a day on another clock is rewritten onto it (`onClock`).
 * Today's rather than the first one on a place's clock: a slot stored before
 * clocks were kept reads as the phone's, and its days stay exactly as they
 * were while days written since are added to it.
 */
export function clockOfDays(days: readonly PrayerDay[]): string {
  const today = days[0]?.clock;
  return readZone(today) ? (today as string) : DEVICE_CLOCK;
}

/** Consecutive days from `start`, each rewritten onto `clock`. */
export function daysOnClock(
  days: readonly PrayerDay[],
  start: Date,
  clock: string,
  step: 1 | -1 = 1,
): TimingsMap[] {
  return days.map((d, i) =>
    onClock(d.timings, addDays(start, i * step), d.clock, clock),
  );
}

/**
 * The week, computed on the device, for the moment between a location
 * change and the provider's answer.
 *
 * Switching to a saved place used to blank the screen until all seven
 * days had come back from the cache or the network — visibly laggy, and
 * for a city not yet cached, a spinner for as long as the round trip took.
 * But the app has always been able to compute the times itself
 * (`computeLocalAdhanTimes`, the offline fallback); it just never used that
 * until the network had FAILED. Now a switch paints these at once and the
 * provider's times replace them a moment later. Same offsets and night
 * times as the real pipeline, so the swap is at most a minute here or
 * there. Returns null if the coordinates cannot be computed against, in
 * which case the caller falls back to the loading state.
 */
export function buildProvisionalWeek(params: {
  latitude: number;
  longitude: number;
  calculationMethod: PrayerAppSettings['calculationMethod'];
  school: PrayerAppSettings['school'];
  prayerOffsets: PrayerOffsetMinutes | undefined;
  imsakRule?: ImsakRule;
  now: Date;
  /**
   * The source the week will come from. Türkiye Takvimi's calendar is not
   * the settings' method (its Fajr at 19°, Isha at 17° and the temkin move
   * every time by ten minutes or more), so painting the settings' method
   * first and swapping to the calendar a moment later — or a minute later,
   * on a slow network — showed a week that was never going to be right.
   */
  provider?: PrayerDataProviderId;
}): TimingsMap[] | null {
  const week: TimingsMap[] = [];
  for (let i = 0; i < WEEK_DAYS; i++) {
    try {
      const date = addDays(params.now, i);
      week.push(
        params.provider === 'namazvakti'
          ? computeNamazvaktiMethodTimes({
              latitude: params.latitude,
              longitude: params.longitude,
              date,
              school: params.school,
            }).timings
          : computeLocalAdhanTimes({
              latitude: params.latitude,
              longitude: params.longitude,
              date,
              calculationMethod: params.calculationMethod,
              school: params.school,
            }).timings,
      );
    } catch {
      break;
    }
  }
  if (week.length === 0) return null;
  return injectNightTimes(
    applyOffsetsToWeek(week, params.prayerOffsets, params.imsakRule),
    params.now,
  );
}

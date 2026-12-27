/**
 * THE LIVE ACTIVITY, ONE PAYLOAD FOR BOTH PLATFORMS — the contract's
 * `LiveActivity` (scripts/contract/widget-contract.ts; docs/rewrite-plan.md,
 * step 1.5).
 *
 * There were two: `PrayerLiveActivityContent` built in syncLiveActivity.ts
 * for iOS and `MihrabLiveActivityPayload` built in notifications/
 * liveActivity.ts for Android, from the same widget payload, with the next
 * prayer as an instant in SECONDS on one and MILLISECONDS on the other, each
 * working out "the prayer that last passed" by its own copy of the same
 * loop, and a dozen fields between them that nothing read.
 *
 * Now the app builds one `LiveActivity`: the widget payload's own days — wall
 * clock, the same `Day`/`Row` the widgets read — with the words and settings
 * the natives need. Each native turns it into the content its renderer
 * already draws, for the minute it draws at (LiveActivityV1.swift,
 * LiveActivityV1.kt), the same way the widgets read v2 (step 1.4). The two
 * functions at the bottom are the reference those adapters are held to by
 * the contract tests, and what the app itself uses to decide, before it
 * posts anything, whether there is a next prayer at all.
 */
import {
  WIDGET_CONTRACT_VERSION,
  type WidgetContractAlertMode,
  type WidgetContractAlertModeKind,
  type WidgetContractClock,
  type WidgetContractDay,
  type WidgetContractLiveActivity,
  type WidgetContractLiveActivityAndroid,
  type WidgetContractLiveActivityAppearance,
  type WidgetContractLiveActivityWords,
  type WidgetContractRow,
} from '../widget/contract.generated';
import type { WidgetPrayerPayload } from '../widget/buildWidgetPayload';
import { DEFAULT_PRAYER_CHANNEL_ID } from '../notifications/notificationSounds';
import {
  hhmm,
  timePair,
  widgetMoment,
  widgetPayloadV2FromV1,
  widgetPrevious,
  type WidgetMoment,
  type WidgetNow,
} from '../widget/widgetPayloadV2';

export type LiveActivityV2Input = {
  /** The widget payload, as `buildWidgetPayload` writes it. */
  payload: WidgetPrayerPayload;
  clock: WidgetContractClock;
  now: Date;
  language: string;
  /** A row key's full localised name. */
  nameOf: (key: string) => string;
  /** A day's Hijri date, localised; '' for none. */
  hijriOf: (dateKey: string) => string;
  /** What a row key's alert does — every day, or on the day named. */
  modeOf: (key: string, dateKey?: string) => WidgetContractAlertModeKind;
  appearance: WidgetContractLiveActivityAppearance;
  android: WidgetContractLiveActivityAndroid;
  words: WidgetContractLiveActivityWords;
};

/** The payload both Live Activities are drawn from. */
export function buildLiveActivityV2(
  input: LiveActivityV2Input,
): WidgetContractLiveActivity {
  const widget = widgetPayloadV2FromV1(input.payload, {
    clock: input.clock,
    now: input.now,
  });
  // The rows carry the full localised name, which both natives draw as the
  // hero label; the widget rows' `name` is whatever the widget wanted.
  const named = (r: WidgetContractRow): WidgetContractRow => ({
    ...r,
    name: input.nameOf(r.key) || r.abbr || r.key,
  });
  const days: WidgetContractDay[] = widget.days.map(d => ({
    ...d,
    prayers: d.prayers.map(named),
    ...(d.sunrise ? { sunrise: named(d.sunrise) } : {}),
    extras: (d.extras ?? []).map(named),
  }));
  return {
    schemaVersion: WIDGET_CONTRACT_VERSION,
    language: input.language,
    clock: input.clock,
    days,
    hijri: days
      .map(d => ({ dateKey: d.dateKey, text: input.hijriOf(d.dateKey) }))
      .filter(h => h.text !== ''),
    ...(widget.hijriFromMaghrib ? { hijriFromMaghrib: true } : {}),
    alertModes: [
      ...new Set(
        days.flatMap(d => [
          ...d.prayers,
          ...(d.sunrise ? [d.sunrise] : []),
          ...(d.extras ?? []),
        ]).map(r => r.key),
      ),
    ].map((key): WidgetContractAlertMode => ({ key, mode: input.modeOf(key) }))
      // …and the days it is otherwise on, each by its date.
      .concat(
        days.flatMap(d =>
          d.prayers
            .map(r => ({ key: r.key, mode: input.modeOf(r.key, d.dateKey), dateKey: d.dateKey }))
            .filter(a => a.mode !== input.modeOf(a.key)),
        ),
      ),
    appearance: input.appearance,
    android: input.android,
    words: input.words,
  };
}

/** A day and minutes after its midnight as epoch ms, in some zone. */
export type EpochOf = (dateKey: string, minutes: number) => number;

/** In the device's zone — `WallClock.date` natively. */
export const deviceEpochOf: EpochOf = (dateKey, minutes) => {
  const [y = NaN, m = NaN, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 0, minutes, 0, 0).getTime();
};

/** Where the Live Activity stands at a moment: next and previous, as instants. */
type LiveMoment = {
  nextRow: WidgetContractRow;
  nextAt: number;
  nextEpochMs: number;
  /** The day whose card the next prayer is a row of: yesterday's for an ʿIshāʾ past midnight. */
  nextCardKey: string;
  /** The day the next prayer falls on. */
  nextDateKey: string;
  /** The day whose Hijri date heads the notification (`liveHijriDateKey`). */
  hijriDateKey: string | null;
  prevEpochMs: number | null;
  shown: WidgetContractDay;
};

/**
 * The day whose Hijri date heads the Android notification — the reference
 * for LiveActivityV1.kt: the day the next prayer falls on; or, with
 * `hijriFromMaghrib`, the day after it once today's Maghrib has passed and
 * the next prayer (ʿIshāʾ, a night mark) is still on today. Null when that
 * day is not in the payload: no date rather than a wrong one. After
 * ʿIshāʾ the next prayer is tomorrow's Fajr and the two rules agree.
 */
function liveHijriDateKey(la: WidgetContractLiveActivity, m: WidgetMoment): string | null {
  if (m.next == null) return null;
  if (m.next.at >= 1440 && m.tomorrow) return m.tomorrow.dateKey;
  if (!la.hijriFromMaghrib || m.now < 0) return m.today.dateKey;
  const maghrib = m.today.prayers.find(r => r.key === 'Maghrib')?.minutes;
  if (maghrib == null || m.now < maghrib) return m.today.dateKey;
  return m.tomorrow ? m.tomorrow.dateKey : null;
}

function liveMoment(
  la: WidgetContractLiveActivity,
  now: WidgetNow,
  epochOf: EpochOf,
): LiveMoment | null {
  const m = widgetMoment(la.days, now);
  if (!m || !m.next) return null;
  const prev = widgetPrevious(m);
  return {
    nextRow: m.next.row,
    nextAt: m.next.at,
    nextEpochMs: epochOf(m.today.dateKey, m.next.at),
    nextCardKey: (la.days[m.todayIndex + Math.round((m.next.at - (m.next.row.minutes ?? m.next.at)) / 1440)] ?? m.today).dateKey,
    nextDateKey:
      m.next.at >= 1440 && m.tomorrow ? m.tomorrow.dateKey : m.today.dateKey,
    hijriDateKey: liveHijriDateKey(la, m),
    prevEpochMs: prev ? epochOf(m.today.dateKey, prev.at) : null,
    shown: m.shown,
  };
}

// ── iOS: the ActivityKit ContentState ────────────────────────────────────

export type IosLiveActivityRow = {
  key: string;
  abbr: string;
  name: string;
  time: string;
  /** Always written — see PrayerLiveActivityAttributes. */
  display: string;
  /** Minutes after the shown day's midnight — what the card places it by. */
  minutes?: number;
};

/** The fields of `PrayerLiveActivityAttributes.ContentState` that are drawn. */
export type IosLiveActivityContent = {
  nextKey: string;
  nextLabel: string;
  nextTime: string;
  nextTimeDisplay: string;
  nextEpochSeconds: number;
  prevEpochSeconds: number;
  rows: IosLiveActivityRow[];
  sunriseRow?: IosLiveActivityRow;
  extraRows: IosLiveActivityRow[];
  accentHex: string;
  systemTinted: boolean;
  tinted: boolean;
};

function iosRow(
  r: WidgetContractRow,
  clock: WidgetContractClock,
): IosLiveActivityRow {
  const pair = timePair(r.minutes, clock);
  return {
    key: r.key,
    abbr: r.abbr ?? '',
    name: r.name ?? '',
    time: pair.time,
    display: pair.display ?? pair.time,
    ...(r.minutes != null ? { minutes: r.minutes } : {}),
  };
}

/**
 * The iOS content at `now` — the reference for LiveActivityV1.swift. Null
 * when nothing is ahead. With nothing passed yet today the progress bar
 * starts an hour before the next prayer, as it always did.
 */
export function liveActivityIosContent(
  la: WidgetContractLiveActivity,
  now: WidgetNow,
  epochOf: EpochOf,
): IosLiveActivityContent | null {
  const clock = la.clock ?? { hour12: false };
  const m = liveMoment(la, now, epochOf);
  if (!m) return null;
  const next = timePair(m.nextAt, clock);
  const appearance = la.appearance;
  return {
    nextKey: m.nextRow.key,
    nextLabel: m.nextRow.name ?? '',
    nextTime: next.time,
    nextTimeDisplay: next.display ?? next.time,
    nextEpochSeconds: m.nextEpochMs / 1000,
    prevEpochSeconds: (m.prevEpochMs ?? m.nextEpochMs - 60 * 60 * 1000) / 1000,
    rows: m.shown.prayers.map(r => iosRow(r, clock)),
    ...(m.shown.sunrise ? { sunriseRow: iosRow(m.shown.sunrise, clock) } : {}),
    extraRows: (m.shown.extras ?? []).map(r => iosRow(r, clock)),
    accentHex: appearance?.accentHex ?? '#22c55e',
    systemTinted: appearance?.systemTinted ?? false,
    tinted: appearance?.tinted ?? false,
  };
}

// ── Android: the MihrabLiveActivityModule payload ────────────────────────

export type AndroidLiveActivityRow = {
  key: string;
  name: string;
  time: string;
  display?: string;
  /** Minutes after the row's day's midnight — what the service places it by. */
  minutes?: number;
  mode: WidgetContractAlertModeKind;
};

export type AndroidLiveActivityDay = {
  dateKey: string;
  hijriLabel: string;
  rows: AndroidLiveActivityRow[];
  sunriseRow?: AndroidLiveActivityRow;
  extraRows: AndroidLiveActivityRow[];
};

/** The fields `MihrabLiveActivityModule` and its service read. */
export type AndroidLiveActivityPayload = {
  nextKey: string;
  /** What the event counted down to is set to, on the day it belongs to. */
  nextMode: WidgetContractAlertModeKind;
  nextLabel: string;
  nextTime: string;
  nextTimeDisplay: string;
  nextEpochMs: number;
  prevEpochMs: number;
  title: string;
  rows: AndroidLiveActivityRow[];
  sunriseRow?: AndroidLiveActivityRow;
  extraRows: AndroidLiveActivityRow[];
  days: AndroidLiveActivityDay[];
  hijriLabel: string;
  showHijri: boolean;
  /**
   * The Hijri date changes at Maghrib: the service, which re-derives the
   * header each time it steps to the next prayer with the app closed,
   * applies the same rule (`MihrabLiveActivityService.recomputeFromDays`).
   */
  hijriFromMaghrib?: true;
  accentHex: string;
  systemAccent: boolean;
  tinted: boolean;
  design: 'timeline' | 'countdown' | 'markers';
  secondMetric: 'time';
  alertActionEnabled: boolean;
  aodActionEnabled: boolean;
  showBeforeMinutes: number;
  adhanChannelId: string;
  adhanSoundId: string;
  defaultChannelId: string;
  fgsText: string;
  alertLabelAdhan: string;
  alertLabelNotification: string;
  alertLabelSilent: string;
  alertOnceWord: string;
  aodHideLabel: string;
  aodShowLabel: string;
  nowWord: string;
  inWord: string;
  atWord: string;
  atPrayerBody: string;
};

/**
 * The Android payload at `now` — the reference for LiveActivityV1.kt. Null
 * when nothing is ahead; the app then posts its plain notification.
 */
export function liveActivityAndroidPayload(
  la: WidgetContractLiveActivity,
  now: WidgetNow,
  epochOf: EpochOf,
): AndroidLiveActivityPayload | null {
  const clock = la.clock ?? { hour12: false };
  const m = liveMoment(la, now, epochOf);
  if (!m) return null;
  const modes = new Map((la.alertModes ?? []).map(a => [`${a.key}@${a.dateKey ?? ''}`, a.mode]));
  const modeOn = (key: string, dateKey: string) => modes.get(`${key}@${dateKey}`) ?? modes.get(`${key}@`) ?? 'notification';
  const hijri = new Map((la.hijri ?? []).map(h => [h.dateKey, h.text ?? '']));
  const rowOn = (dateKey: string) => (r: WidgetContractRow): AndroidLiveActivityRow => ({
    key: r.key,
    name: r.name ?? '',
    ...timePair(r.minutes, clock),
    ...(r.minutes != null ? { minutes: r.minutes } : {}),
    mode: modeOn(r.key, dateKey),
  });
  const next = timePair(m.nextAt, clock);
  const nextTimeDisplay = next.display ?? next.time;
  const nextLabel = m.nextRow.name ?? '';
  const a = la.appearance;
  const android = la.android;
  const w = la.words;
  const row = rowOn(m.shown.dateKey);
  return {
    nextKey: m.nextRow.key,
    nextMode: modeOn(m.nextRow.key, m.nextCardKey),
    nextLabel,
    nextTime: hhmm(m.nextAt),
    nextTimeDisplay,
    nextEpochMs: m.nextEpochMs,
    prevEpochMs: m.prevEpochMs ?? 0,
    title: `${nextLabel} · ${nextTimeDisplay}`,
    rows: m.shown.prayers.map(row),
    ...(m.shown.sunrise ? { sunriseRow: row(m.shown.sunrise) } : {}),
    extraRows: (m.shown.extras ?? []).map(row),
    days: la.days
      .filter(d => !d.estimated)
      .map(d => ({
        dateKey: d.dateKey,
        hijriLabel: hijri.get(d.dateKey) ?? '',
        rows: d.prayers.map(rowOn(d.dateKey)),
        ...(d.sunrise ? { sunriseRow: rowOn(d.dateKey)(d.sunrise) } : {}),
        extraRows: (d.extras ?? []).map(rowOn(d.dateKey)),
      })),
    hijriLabel: (m.hijriDateKey ? hijri.get(m.hijriDateKey) : undefined) ?? '',
    showHijri: true,
    ...(la.hijriFromMaghrib ? { hijriFromMaghrib: true as const } : {}),
    accentHex: a?.accentHex ?? '#22c55e',
    systemAccent: a?.systemAccent ?? false,
    tinted: a?.tinted ?? false,
    design: a?.design ?? 'countdown',
    secondMetric: 'time',
    alertActionEnabled: android?.alertActionEnabled ?? false,
    aodActionEnabled: android?.aodActionEnabled ?? false,
    showBeforeMinutes: android?.showBeforeMinutes ?? 0,
    adhanChannelId: android?.adhanChannelId ?? DEFAULT_PRAYER_CHANNEL_ID,
    adhanSoundId: android?.adhanSoundId ?? 'default',
    defaultChannelId: android?.defaultChannelId ?? DEFAULT_PRAYER_CHANNEL_ID,
    fgsText: w?.fgsText ?? '',
    alertLabelAdhan: w?.alertLabelAdhan ?? '',
    alertLabelNotification: w?.alertLabelNotification ?? '',
    alertLabelSilent: w?.alertLabelSilent ?? '',
    alertOnceWord: w?.alertOnceWord ?? '',
    aodHideLabel: w?.aodHideLabel ?? '',
    aodShowLabel: w?.aodShowLabel ?? '',
    nowWord: w?.nowWord ?? '',
    inWord: w?.inWord ?? '',
    atWord: w?.atWord ?? '',
    atPrayerBody: w?.atPrayerBody ?? '',
  };
}

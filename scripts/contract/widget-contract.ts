/**
 * THE CONTRACT BETWEEN THE APP AND ITS WIDGETS — payload v2.
 *
 * The one description of everything the app hands its home-screen widgets
 * and everything the widgets hand back. `scripts/gen-widget-contract.ts`
 * turns it into TypeScript types, Swift `Codable` structs and Kotlin data
 * classes, checked in, and a jest test fails when those are stale.
 *
 * Why this exists (docs/rewrite-plan.md, Phase 1): three platforms each
 * kept their own idea of the payload's shape, and times crossed as
 * formatted text that sixteen hand-written parsers turned back into
 * numbers. The bugs were the gaps between those ideas — a Live Activity
 * that never appeared on a 24-hour clock because one field the app left
 * out was one the decoder required.
 *
 * ── RULES THE GENERATED READERS FOLLOW ──────────────────────────────
 *
 *   required  missing or the wrong type → the object it belongs to is
 *             unreadable. Kept for what a surface cannot draw without.
 *   default   missing or the wrong type → the default. The writer may
 *             leave it out when it IS the default (the payload is read on
 *             every widget redraw; size is real).
 *   neither   missing or the wrong type → null.
 *   lists     one unreadable element is dropped, not the list.
 *
 * So a mistake on the writing side costs one detail, never the widget.
 *
 * ── TIMES ────────────────────────────────────────────────────────────
 *
 * Wall clock, not instants: `minutes` after the local midnight that starts
 * the row's `dateKey` (1440 and past for the night after it). Every prayer
 * time the app holds is a wall-clock time in the clock of the place it
 * belongs to (see src/prayer/timezoneShift.ts, issue #56), and an instant
 * would redraw a stored place's table in the device's zone.
 * `Day.utcOffsetMinutes` says which offset the times were computed under,
 * so a reader can tell when the device's offset for that date has moved on
 * since.
 *
 * Turning minutes into text or an instant is done by one helper per
 * platform — WallClock.swift, WallClock.kt, src/widget/wallClock.ts — and
 * nowhere else.
 */

const t = {
  string: (o = {}) => ({ kind: 'string', ...o }),
  int: (o = {}) => ({ kind: 'int', ...o }),
  long: (o = {}) => ({ kind: 'long', ...o }),
  double: (o = {}) => ({ kind: 'double', ...o }),
  bool: (o = {}) => ({ kind: 'bool', ...o }),
  enumOf: (values: any, o = {}) => ({ kind: 'enum', values, ...o }),
  ref: (name: any, o = {}) => ({ kind: 'ref', name, ...o }),
  list: (of: any, o = {}) => ({ kind: 'list', of, ...o }),
};

const REQUIRED = { required: true };

export const version = 2;
export const types = [
    // ── The payload ─────────────────────────────────────────────────
    {
      name: 'Payload',
      doc: 'Everything the home-screen widgets draw. Written by the app, read on every widget redraw.',
      fields: [
        ['schemaVersion', t.int(REQUIRED), 'Always 2 for this shape.'],
        [
          'language',
          t.string({ default: '' }),
          "The app's language tag (`sv`, `ar`). Native chrome resolves its own strings against it, so one widget never speaks two languages.",
        ],
        [
          'clock',
          t.ref('Clock', { default: 'fallback' }),
          'How to write a time.',
        ],
        ['locationName', t.string({ default: '' }), 'Short place label.'],
        [
          'days',
          t.list(t.ref('Day'), REQUIRED),
          "Today first, then the days after it. Readers pick the entry whose `dateKey` is the device's local date, so a widget keeps rolling forward without the app.",
        ],
        ['seasonal', t.ref('Seasonal'), 'Jumuʿah, Ramadan, Eid accents.'],
        [
          'today',
          t.ref('Today'),
          "Today's five with their journal status — the Log Today widget.",
        ],
        [
          'practice',
          t.ref('Practice'),
          'Streak and the practice grid. Absent means "do not draw", never zero.',
        ],
        [
          'reading',
          t.ref('Reading'),
          'Where the reader left off, and what the khatmah asks of today.',
        ],
        ['hijri', t.ref('Hijri'), "Today's Hijri date and the month after it."],
        [
          'hijriDays',
          t.list(t.ref('Hijri'), { default: [] }),
          "The same for the first week of `days`, keyed by `dateKey`: a widget that rolls onto the next day without the app draws that day's date, not the one it was built on. A reader falls back to `hijri` only when the list is empty (an older app); past the week it draws no Hijri date rather than a wrong one. A week, not the window: thirty would cost 4 KB of a 32 KB payload.",
        ],
        [
          'hijriFromMaghrib',
          t.bool({ default: false }),
          "The reader set the Hijri date to change at Maghrib (Settings → Calendar & Ramadan). A widget then draws today's entry of `hijriDays` until today's Maghrib row and the NEXT day's from it until midnight; with no Maghrib row today it stays on today's, and past the list it draws no date rather than a wrong one. The rule is `hijriAt` in each platform's WidgetPayloadV1, held to the same answers by the contract fixtures.",
        ],
        [
          'tasbih',
          t.ref('Tasbih'),
          'The dhikr counter, for the Tasbih widget.',
        ],
        [
          'sinceAdhanMinutes',
          t.int({ default: 0 }),
          "Issue #111: for this many minutes after one of the five prayers comes in, the prayer card counts UP from it (\"12:34 since Dhuhr\") instead of down to what is next; 0 is off. Never after Sunrise or a night mark. The window ends early, halfway to the next time on the card, so the countdown to a prayer that is close is never hidden. The rule is `sinceAdhanEnd` in each platform's WidgetPayloadV1, held to the same answers by the contract fixtures (`since`).",
        ],
      ],
    },
    {
      name: 'Clock',
      doc: "The user's clock, resolved by the app (Settings → Appearance, else the device). Digits are always Latin; only the day-period marker is localised, exactly as src/utils/clockFormat.ts writes it.",
      fields: [
        ['hour12', t.bool({ default: false }), '12-hour clock.'],
        [
          'am',
          t.string({ default: 'AM' }),
          'Morning marker in the app language.',
        ],
        [
          'pm',
          t.string({ default: 'PM' }),
          'Afternoon marker in the app language.',
        ],
        [
          'periodFirst',
          t.bool({ default: false }),
          'Marker before the digits (下午5:31).',
        ],
        [
          'isolate',
          t.bool({ default: false }),
          'Wrap a joined time in LRI…PDI: a right-to-left language with a Latin marker (Urdu "AM"), which a right-to-left line would otherwise set as "AM 5:35".',
        ],
        [
          'shiftMinutes',
          t.int({ default: 0 }),
          "How far the place's clock runs ahead of the phone's, in minutes (0: the same clock). A time is WRITTEN this much later than its `minutes` — the place's own clock, as the app writes it — and nothing else changes: `minutes` stay on the phone's clock, which is what every instant, countdown and alarm is made from. A place in another zone only (a saved Makkah on a phone in Stockholm: 120).",
        ],
      ],
    },
    {
      name: 'Day',
      doc: 'One local calendar day of prayer times.',
      fields: [
        ['dateKey', t.string(REQUIRED), 'Local YYYY-MM-DD.'],
        [
          'utcOffsetMinutes',
          t.int(),
          "The device's UTC offset at local noon of this date when the app built it. A reader whose own offset for the date differs is looking at times computed under rules that no longer apply (#56).",
        ],
        ['label', t.string({ default: '' }), 'Short day label ("Wed, Apr 9").'],
        [
          'prayers',
          t.list(t.ref('Row'), REQUIRED),
          'The five ṣalāh, Fajr to ʿIshāʾ.',
        ],
        ['sunrise', t.ref('Row'), 'Absent when the user turned Sunrise off.'],
        [
          'extras',
          t.list(t.ref('Row'), { default: [] }),
          'The extra rows the user turned on — Ishrāq, and the night marks: Islamic Midnight, the Last Third, the First Third — as the app groups them with this day. A renderer with room draws Ishrāq after Sunrise.',
        ],
        [
          'estimated',
          t.bool({ default: false }),
          'True for a day the app had no times for, filled with the day before\'s. Only its Fajr is offered as "next", exactly as the app does.',
        ],
      ],
    },
    {
      name: 'Row',
      doc: 'One time on one day.',
      fields: [
        [
          'key',
          t.string(REQUIRED),
          '`Fajr`, `Sunrise`, `Midnight`, … — never localised.',
        ],
        ['name', t.string({ default: '' }), 'Full localised name.'],
        ['abbr', t.string({ default: '' }), 'Short label for narrow layouts.'],
        [
          'minutes',
          t.int(),
          'Minutes after local midnight of the day: 0–1439, or 1440 and more for a row that falls after the midnight ending the day (ʿIshāʾ or the First Third past midnight, some nights), and below 0 for one on the evening before (an Imsak at a high latitude). Null when the time does not occur at this latitude; draw a dash.',
        ],
      ],
    },
    {
      name: 'Seasonal',
      doc: 'Seasonal accents.',
      fields: [
        ['jumuah', t.bool({ default: false }), 'Friday before Maghrib.'],
        ['ramadan', t.bool({ default: false }), 'Inside Ramadan.'],
        [
          'eid',
          t.enumOf(['fitr', 'adha'], { name: 'Eid' }),
          'Eid day, or null.',
        ],
      ],
    },
    // ── Blocks ──────────────────────────────────────────────────────
    {
      name: 'Today',
      doc: "Today's five as the Log Today widget needs them.",
      fields: [
        [
          'dateKey',
          t.string(REQUIRED),
          "Local YYYY-MM-DD. A widget that slept through midnight must not draw yesterday's ticks as today's.",
        ],
        ['logged', t.int({ default: 0 })],
        ['loggable', t.int({ default: 0 })],
        ['owed', t.int({ default: 0 }), 'Missed today and not yet made up.'],
        ['prayers', t.list(t.ref('TodayPrayer'), { default: [] })],
        [
          'pauses',
          t.list(t.ref('LogPause'), { default: [] }),
          'When logging is paused (docs/ramadan-excused-plan.md, T16): a prayer a pause covers and nothing is logged for takes no tap, is not offered next and is not counted. Decided at draw time with `logPaused`, so a block the widget rolls onto the next day keeps it. Only from today on, the start clamped to today\'s Fajr; never why. Empty while the feature is off.',
        ],
      ],
    },
    {
      name: 'LogPause',
      doc: 'One stretch with logging paused: from a prayer, inclusive, to a prayer, exclusive.',
      fields: [
        ['from', t.ref('LogSlot', REQUIRED), 'The first prayer paused.'],
        ['to', t.ref('LogSlot'), 'The first prayer not paused; null while it is still on.'],
      ],
    },
    {
      name: 'LogSlot',
      doc: 'A day and one of the five. Ordered by the date, then by the prayer\'s place among the five.',
      fields: [
        ['date', t.string(REQUIRED), 'Local YYYY-MM-DD.'],
        ['prayer', t.string(REQUIRED), 'Fajr, Dhuhr, Asr, Maghrib or Isha.'],
      ],
    },
    {
      name: 'TodayPrayer',
      doc: 'One prayer on the Log Today widget.',
      fields: [
        ['key', t.string(REQUIRED), 'Journal prayer key.'],
        ['name', t.string({ default: '' }), 'Localised name.'],
        ['minutes', t.int(), 'Its time today, as `Row.minutes`.'],
        [
          'status',
          t.enumOf(['on-time', 'late', 'missed', 'qadha'], {
            name: 'PrayerStatus',
          }),
          'Journal status; null when nothing is recorded.',
        ],
        [
          'due',
          t.bool({ default: false }),
          'Its time has arrived; only a due prayer takes a tap.',
        ],
      ],
    },
    {
      name: 'Practice',
      doc: 'Practice history.',
      fields: [
        ['streak', t.int({ default: 0 })],
        ['bestStreak', t.int({ default: 0 })],
        [
          'loggedToday',
          t.int({ default: 0 }),
          'Of the five, how many are logged today.',
        ],
        [
          'owed',
          t.int({ default: 0 }),
          'Missed and not yet made up, all time.',
        ],
        [
          'sunnahRate',
          t.double(),
          'Sunnah kept this month as a fraction; null before there is a denominator.',
        ],
        ['fastsThisMonth', t.int({ default: 0 })],
        [
          'days',
          t.list(t.ref('PracticeDay'), { default: [] }),
          'Oldest first, ending today; empty days omitted.',
        ],
        [
          'since',
          t.string(),
          'First day with a prayer entry, YYYY-MM-DD. Before it an empty square means "not started yet", after it "not filled in".',
        ],
      ],
    },
    {
      name: 'PracticeDay',
      doc: "One day's marks on the practice grid. Short keys: up to 210 of these ride in every payload.",
      fields: [
        ['d', t.string(REQUIRED), 'Local YYYY-MM-DD.'],
        [
          'kw',
          t.int({ default: 0 }),
          'Weighted score ×100 — on-time 100, late 70, qadha 45 — summed over the five, capped at 500.',
        ],
        ['l', t.int({ default: 0 }), 'How many of the five carry any entry.'],
        [
          'm',
          t.bool({ default: false }),
          'A prayer recorded missed and not made up.',
        ],
        ['f', t.bool({ default: false }), 'A completed fast.'],
        ['s', t.int({ default: 0 }), 'Sunnah units kept.'],
        [
          'p',
          t.string({ default: '' }),
          "The five prayers, Fajr to Isha, one letter each: o on time, l late, m missed, q made up, '-' nothing. Empty on a payload written before the widgets drew the record by prayer.",
        ],
      ],
    },
    {
      name: 'Reading',
      doc: 'The Continue Reading widget.',
      fields: [
        ['surah', t.int({ default: 1 })],
        ['surahName', t.string({ default: '' }), 'Localised surah name.'],
        ['ayah', t.int({ default: 1 })],
        ['page', t.int({ default: 1 })],
        ['juz', t.int({ default: 1 })],
        ['pagesRead', t.int({ default: 0 })],
        ['totalPages', t.int({ default: 604 })],
        ['bookmarks', t.int({ default: 0 })],
        ['lastReadAt', t.long(), 'Epoch ms of the last page turn.'],
        [
          'mode',
          t.enumOf(['mushaf', 'translation'], {
            name: 'ReaderMode',
            default: 'translation',
          }),
          'Which reader a tap opens — decided by the app, which knows whether the muṣḥaf is on disk.',
        ],
        ['khatmah', t.ref('Khatmah')],
        [
          'started',
          t.bool({ default: false }),
          'False when the Qurʾān has never been opened.',
        ],
        [
          'downloaded',
          t.bool({ default: false }),
          'The muṣḥaf page images are on disk.',
        ],
      ],
    },
    {
      name: 'Khatmah',
      doc: "Today's share of the khatmah plan.",
      fields: [
        ['day', t.int({ default: 1 }), '1-based day of the plan.'],
        ['targetDays', t.int({ default: 0 })],
        ['pagesToday', t.int({ default: 0 })],
        ['doneToday', t.int({ default: 0 })],
        ['behindBy', t.int({ default: 0 })],
        ['daysLeft', t.int({ default: 0 })],
        [
          'skipped',
          t.int({ default: 0 }),
          'Pages left unread behind the reader.',
        ],
      ],
    },
    {
      name: 'Hijri',
      doc: "Today's Hijri date.",
      fields: [
        [
          'dateKey',
          t.string({ default: '' }),
          'The civil day it is for; set in `hijriDays`.',
        ],
        ['day', t.int(REQUIRED)],
        ['month', t.int(REQUIRED)],
        ['year', t.int(REQUIRED)],
        ['monthName', t.string({ default: '' })],
        ['label', t.string({ default: '' }), 'The whole date, localised.'],
        ['nextMonthName', t.string({ default: '' })],
        ['nextMonthInDays', t.int({ default: 0 })],
      ],
    },
    {
      name: 'Tasbih',
      doc: 'The dhikr counter.',
      fields: [
        ['presetId', t.string({ default: '' })],
        ['label', t.string({ default: '' }), 'Localised transliteration.'],
        ['arabic', t.string({ default: '' })],
        ['count', t.int({ default: 0 })],
        ['target', t.int({ default: 0 }), '0 means open counting.'],
        ['unbounded', t.bool({ default: false })],
        ['index', t.int({ default: 0 }), 'Position in the preset cycle.'],
        ['total', t.int({ default: 0 }), 'Cycle length.'],
        [
          'counts',
          t.list(t.int(), { default: [] }),
          "Every preset's count, in order.",
        ],
        [
          'labels',
          t.list(t.string(), { default: [] }),
          "Every preset's label — the widget steps the cycle in its own process.",
        ],
        ['targets', t.list(t.int(), { default: [] })],
        ['unboundedFlags', t.list(t.bool(), { default: [] })],
        [
          'todayTotal',
          t.int({ default: 0 }),
          'Beads counted today, across presets.',
        ],
        ['todayRounds', t.int({ default: 0 })],
      ],
    },
    // ── The Live Activity ───────────────────────────────────────────
    {
      name: 'LiveActivity',
      doc: 'What a Live Activity draws — the iOS Lock Screen card and Dynamic Island, and the Android pinned notification — as one payload built once for both (docs/rewrite-plan.md, step 1.5). Before it there were two, built in two places, with the next prayer as an instant in seconds on one and milliseconds on the other. Times are wall clock, as the widgets\' are; each native works out "next" and "previous" for the minute it draws at.',
      fields: [
        ['schemaVersion', t.int(REQUIRED), 'Always 2 for this shape.'],
        [
          'language',
          t.string({ default: '' }),
          "The app's language tag.",
        ],
        ['clock', t.ref('Clock', { default: 'fallback' }), 'How to write a time.'],
        [
          'days',
          t.list(t.ref('Day'), REQUIRED),
          "The widget payload's days, today first, each row carrying its localised full name.",
        ],
        [
          'hijri',
          t.list(t.ref('DayText'), { default: [] }),
          'The Hijri date of each day, localised. Android heads the notification with the one the next prayer falls on.',
        ],
        [
          'hijriFromMaghrib',
          t.bool({ default: false }),
          "The Hijri date changes at Maghrib: between today's Maghrib and midnight the notification is headed with the NEXT day's date, although the prayer it counts to (ʿIshāʾ) is still on today's.",
        ],
        [
          'alertModes',
          t.list(t.ref('AlertMode'), { default: [] }),
          "What each prayer's alert does, for the Android lock-screen alert button.",
        ],
        [
          'appearance',
          t.ref('LiveActivityAppearance', { default: 'fallback' }),
          'Accent and style.',
        ],
        [
          'android',
          t.ref('LiveActivityAndroid', { default: 'fallback' }),
          'What only the Android notification needs.',
        ],
        [
          'words',
          t.ref('LiveActivityWords', { default: 'fallback' }),
          'Words the Android notification draws, in the app language — the thirteen locales live in the app.',
        ],
      ],
    },
    {
      name: 'DayText',
      doc: 'A line of text that belongs to one day.',
      fields: [
        ['dateKey', t.string(REQUIRED), 'Local YYYY-MM-DD.'],
        ['text', t.string({ default: '' })],
      ],
    },
    {
      name: 'AlertMode',
      doc: 'What one prayer does when its time comes.',
      fields: [
        ['key', t.string(REQUIRED), 'Row key.'],
        [
          'mode',
          t.enumOf(['adhan', 'notification', 'silent'], {
            name: 'AlertModeKind',
            ...REQUIRED,
          }),
          'As Settings → Notifications shows it.',
        ],
        [
          'dateKey',
          t.string({ default: '' }),
          "The one day this is for (`YYYY-MM-DD`), where a weekday has a choice of its own; empty: every day another entry does not name.",
        ],
      ],
    },
    {
      name: 'LiveActivityAppearance',
      doc: 'How the Live Activity is tinted and laid out.',
      fields: [
        [
          'accentHex',
          t.string({ default: '#22c55e' }),
          "The app accent's light swatch, #RRGGBB.",
        ],
        [
          'systemTinted',
          t.bool({ default: false }),
          'iOS: follow the system tint (Liquid Glass) instead of the accent.',
        ],
        [
          'systemAccent',
          t.bool({ default: false }),
          'Android: follow the Material You accent, re-read natively on each repost.',
        ],
        [
          'tinted',
          t.bool({ default: false }),
          '"Tinted surfaces": the accent becomes the card\'s background.',
        ],
        [
          'design',
          t.enumOf(['timeline', 'countdown', 'markers'], {
            name: 'LiveActivityDesign',
            default: 'countdown',
          }),
          'Android: which of the three layouts.',
        ],
      ],
    },
    {
      name: 'LiveActivityAndroid',
      doc: 'The Android notification\'s own settings.',
      fields: [
        [
          'alertActionEnabled',
          t.bool({ default: false }),
          'Offer the button that changes the next alert once.',
        ],
        [
          'aodActionEnabled',
          t.bool({ default: false }),
          'Offer the hide/show-on-lock-screen button.',
        ],
        [
          'showBeforeMinutes',
          t.int({ default: 0 }),
          'Show the card only from this many minutes before the next prayer; 0 shows it always.',
        ],
        [
          'adhanChannelId',
          t.string({ default: 'prayer-times-tone' }),
          'The notification channel an adhan alert posts to.',
        ],
        ['adhanSoundId', t.string({ default: 'default' }), 'The adhan chosen.'],
        [
          'defaultChannelId',
          t.string({ default: 'prayer-times-tone' }),
          'The channel a plain alert posts to.',
        ],
      ],
    },
    {
      name: 'LiveActivityWords',
      doc: 'Localised words for the Android notification.',
      fields: [
        ['fgsText', t.string({ default: '' }), 'The foreground service line.'],
        ['alertLabelAdhan', t.string({ default: '' })],
        ['alertLabelNotification', t.string({ default: '' })],
        ['alertLabelSilent', t.string({ default: '' })],
        ['alertOnceWord', t.string({ default: '' }), '"once", after a changed alert.'],
        ['aodHideLabel', t.string({ default: '' })],
        ['aodShowLabel', t.string({ default: '' })],
        ['nowWord', t.string({ default: '' })],
        ['inWord', t.string({ default: '' })],
        ['atWord', t.string({ default: '' })],
        [
          'atPrayerBody',
          t.string({ default: '' }),
          'The body of the alert the button posts.',
        ],
      ],
    },
    // ── Back to the app ─────────────────────────────────────────────
    {
      name: 'LogQueueEntry',
      doc: 'One Log Today tap, queued by the widget until the app drains it. Same wire shape as v1.',
      fields: [
        ['d', t.string(REQUIRED), 'Local YYYY-MM-DD the tap was for.'],
        ['p', t.string(REQUIRED), 'Journal prayer key.'],
        [
          't',
          t.long({ ...REQUIRED, truncate: true }),
          'Epoch ms of the tap. Read with its fraction dropped: widgets before the contract wrote a fractional Double here, and a tap queued by one must survive the update.',
        ],
      ],
    },
    {
      name: 'TasbihQueueEntry',
      doc: 'One Tasbih widget action. Same wire shape as v1.',
      fields: [
        [
          'a',
          t.enumOf(['inc', 'reset', 'next'], {
            name: 'TasbihAction',
            ...REQUIRED,
          }),
          'Action.',
        ],
        [
          't',
          t.long({ ...REQUIRED, truncate: true }),
          'Epoch ms. Read with its fraction dropped, as the log tap is.',
        ],
        [
          'n',
          t.long(),
          'Run length for coalesced taps; absent means one. A long so an absurd count still reads, and is clamped by the rule rather than dropped by the reader.',
        ],
      ],
    },
  ];

/**
 * The Log widget has to know what time it is.
 *
 * Reported on iOS, macOS and Android at once, which was the clue: the
 * adhan passes, and the prayer it belongs to is not offered for logging
 * until the app is opened. No chip to tap, the footer still naming the
 * prayer that has already been called, the countdown still counting to a
 * moment in the past.
 *
 * One cause, three symptoms. `buildTodayBlock` stamps a `due` boolean into
 * the payload — `at <= now` at the instant the app writes it — and every
 * renderer read that flag as though it tracked the clock. It cannot: the
 * payload is written when the app is open, and the whole point of a widget
 * is the hours when it is not.
 *
 * Both platforms were ALREADY waking up correctly. Android arms an alarm
 * at each prayer boundary and fans a redraw out to every provider; iOS
 * emits a timeline entry at each remaining prayer time. Both then redrew
 * the identical frozen boolean, which is why the wake-ups were invisible
 * and the bug looked like "the widget never refreshes".
 *
 * So the fix is not more refreshing. It is that the renderer decides
 * dueness itself, from the row's `HH:mm` against the clock at the moment
 * it is drawing — with the payload's flag kept only as the fallback for a
 * row whose time will not parse, or a block that is not about today.
 */
import { readFileSync } from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const kt = (name: string) =>
  readFileSync(
    path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'prayer_times', name),
    'utf8',
  );
const swift = (name: string) =>
  readFileSync(path.join(ROOT, 'ios', 'PrayerWidgetExtension', name), 'utf8');

// The Log card is drawn by Glance now; the RemoteViews provider it replaced
// is a receiver shell. The dueness predicate lives in the Glance widget.
const log = kt('glance/LogGlanceWidget.kt');
const support = kt('glance/GlanceSupport.kt');
const glanceWidgets = kt('glance/GlanceWidgets.kt');
const provider = kt('PrayerWidgetProvider.kt');
const logReceiver = kt('PrayerWidgetLogProvider.kt');
const logToday = swift('LogTodayWidget.swift');

describe('android decides dueness at draw time', () => {
  it('has one predicate, and it reads the clock', () => {
    expect(log).toMatch(
      /private fun isDue\(pr: WidgetContract\.TodayPrayer, describesToday: Boolean, now: Now\): Boolean/,
    );
    expect(log).toMatch(/return at <= now\.minutes/);
  });

  it('reads the payload flag only as a fallback', () => {
    // Exactly one `due` read of the payload row: the one inside isDue that
    // covers an unparseable time or a block about another day.
    const reads = log.match(/\bpr\.due\b/g) ?? [];
    expect(reads).toHaveLength(1);
    expect(log).toMatch(/if \(!describesToday \|\| at == null\) return pr\.due/);
  });

  it('feeds the clock to every place that asked the flag', () => {
    // The chips, the footer line, and the countdown's "what is next".
    expect(log).toMatch(/due = isDue\(pr, describesToday, now\)/);
    expect(log).toMatch(/if \(isDue\(pr, describesToday, now\) && pr\.status == null/);
    expect(log).toMatch(/firstOrNull \{ !isDue\(it, describesToday, now\) \}/);
  });

  it('knows which day the block is about', () => {
    // Dueness computed from today's clock is a claim about today. Asserting
    // it over a stale block would offer prayers for logging against a date
    // the user never touched.
    expect(log).toMatch(/val describesToday = dateKey == now\.dateKey/);
    // ...and "now" carries WallClock's Gregorian date key, the payload's own.
    expect(support).toMatch(/Now\(t, WallClock\.dateKey\(t\), WallClock\.minutesOf\(t\)\)/);
  });

  it('still gets woken at each boundary', () => {
    // The fix above is worthless without this, and this was worthless
    // without the fix above.
    expect(provider).toMatch(/ACTION_PRAYER_TIME_ELAPSED -> requestUpdate\(context\)/);
    expect(logReceiver).toMatch(/PrayerWidgetProvider\.ACTION_PRAYER_TIME_ELAPSED ->\s*PrayerWidgetProvider\.requestUpdate\(context\)/);
    // The Log card is in the one redraw fan-out, both placements of it.
    expect(glanceWidgets).toContain('LogWidgetReceiver::class.java');
    expect(glanceWidgets).toContain('LogTallWidgetReceiver::class.java');
    expect(provider).toMatch(/fun armWidgetAlarms/);
  });
});

describe('ios and macos decide dueness per timeline entry', () => {
  it('has the predicate, and it takes the moment to judge against', () => {
    expect(logToday).toMatch(/func logIsDue\(/);
    expect(logToday).toMatch(/at when: Date/);
    // The entry's own wall-clock minute, through the contract's WallClock.
    expect(logToday).toMatch(/return at <= WallClock\.minutes\(of: when, calendar: calendar\)/);
  });

  it('judges against the entry date, not the render time', () => {
    // WidgetKit builds the whole day's entries in one pass, so "now" during
    // construction is the wrong clock for an entry dated four hours out.
    expect(logToday).toMatch(/logIsDue\(p, in: t, at: entry\.date\)/);
  });

  it('reads the payload flag only as a fallback', () => {
    const reads = logToday.match(/\breturn p\.due\b/g) ?? [];
    expect(reads).toHaveLength(2); // unparseable time / not today, and no block
    expect(logToday).not.toMatch(/p\.due \? \.due : \.waiting/);
    // Due by the clock, unless logging is paused for it (T16).
    expect(logToday).toMatch(/default: return isDue\(p\) && !isPaused\(p\) \? \.due : \.waiting/);
  });

  it('the footer counts to the next EVENT, not the next loggable chip', () => {
    // The chips are the five, by definition — they are what you tap. The
    // countdown is what is next, which on a phone with the Last Third
    // turned on is the Last Third. Reading the chip list here is what had
    // this card saying "Fajr" beside a Lock Screen counting the forty
    // minutes to it.
    expect(logToday).toMatch(/private func nextEvent\(\)/);
    expect(logToday).toMatch(
      /widgetEvents\(rows: p\.rows, sunriseRow: p\.sunriseRow, extraRows: p\.extraRows\)/,
    );
    expect(logToday).not.toMatch(/first\(where: \{ !isDue\(\$0, t\) \}\)/);
  });

  it('takes the earliest still ahead, not the first in the list', () => {
    // Display order is not the clock: the First Third is listed last and
    // falls that evening, the night marks are listed under the date whose
    // small hours they belong to.
    expect(logToday).toMatch(/\.min\(by: \{ \$0\.0 < \$1\.0 \}\)/);
  });

  it('still emits an entry at every remaining prayer time', () => {
    // Deciding correctly at draw time only helps if something draws.
    expect(logToday).toMatch(/var boundaries: \[Date\] = \[now\]/);
    expect(logToday).toMatch(/boundaries\.append\(d\)/);
    expect(logToday).toMatch(/policy: \.after\(nextMidnight\)/);
  });

  it('wakes at the night marks too, or the countdown cannot leave one', () => {
    expect(logToday).toMatch(/times \+= widgetEvents\(/);
  });
});

describe('the payload still carries the flag', () => {
  // Not dead weight: an older widget binary reading a newer payload — the
  // state of every device between the app updating and the user rebooting
  // — has nothing else to go on.
  it('buildTodayBlock keeps writing due', () => {
    const blocks = readFileSync(path.join(ROOT, 'src', 'widget', 'widgetBlocks.ts'), 'utf8');
    expect(blocks).toMatch(/due: at != null && at\.getTime\(\) <= now\.getTime\(\)/);
  });

  it('and a 24-hour time for the widgets to compare', () => {
    // formatDisplayTime zero-pads and never localises; both native
    // predicates split on ":" and would fail on "1:12 PM".
    const times = readFileSync(path.join(ROOT, 'src', 'utils', 'prayerTimes.ts'), 'utf8');
    expect(times).toMatch(
      /export function formatDisplayTime[\s\S]*?padStart\(2, '0'\)}:\$\{String\(minute\)\.padStart\(2, '0'\)}/,
    );
  });
});

/**
 * #81: the Log widget did not move to the next day by itself.
 *
 * The `today` block is the journal as the app last saw it, dated when it
 * was written. Overnight with the app closed, the card kept drawing
 * yesterday's date and ticks, and a chip tapped in the morning was queued
 * against yesterday — until the app was opened. Both renderers now roll the
 * block onto today's date from the schedule the payload already carries:
 * today's five at today's times, nothing recorded, taps on top.
 */
describe('the Log widget rolls onto the new day without the app (#81)', () => {
  const glance = kt('glance/LogGlanceWidget.kt');
  const support = kt('glance/GlanceSupport.kt');
  const swift = readFileSync(path.join(ROOT, 'ios', 'PrayerWidgetExtension', 'LogTodayWidget.swift'), 'utf8');

  it('android: an older block is rebuilt for today, from today\'s schedule, with nothing logged', () => {
    const fn = support.slice(support.indexOf('fun todayOf('), support.indexOf('fun describesToday('));
    expect(fn).toMatch(/if \(block\.dateKey >= now\.dateKey\) return block/);
    expect(fn).toMatch(/p\.days\.firstOrNull \{ it\.dateKey == now\.dateKey && !it\.estimated \}/);
    expect(fn).toMatch(/dateKey = now\.dateKey,\s*logged = 0,/);
    expect(fn).toMatch(/minutes = day\.prayers\.firstOrNull \{ it\.key == pr\.key \}\?\.minutes,\s*status = null,/);
  });

  it('android: the card and a tap both use the rolled day', () => {
    expect(glance).toMatch(/GlancePayload\.todayOf\(it, now\)\s*\}\?\.let \{ model\(context, p, it, now\) \}/);
    const tap = glance.slice(glance.indexOf('class LogTap'));
    expect(tap).toMatch(/val today = GlancePayload\.live\(context, now\)\?\.let \{ GlancePayload\.todayOf\(it, now\) \}/);
    expect(tap).toMatch(/val date = today\?\.dateKey/);
    expect(tap).not.toMatch(/\?\.today\?\.dateKey/);
    // "3 of 5 today" on the graph line follows the chips on a rolled day.
    expect(glance).toMatch(/if \(today === p\.today\) p\.practice else p\.practice\?\.copy\(loggedToday = logged\)/);
  });

  it('ios: the entry and the timeline use the rolled day and its rows', () => {
    const fn = swift.slice(swift.indexOf('func logToday('), swift.indexOf('struct LogTodayProvider'));
    expect(fn).toMatch(/if block\.dateKey >= key \{ return \(block, nil\) \}/);
    expect(fn).toMatch(/p\.days\?\.first\(where: \{ \$0\.dateKey == key \}\)/);
    expect(fn).toMatch(/status: nil, due: false/);
    expect(fn).toMatch(/WidgetPayload\.Today\(dateKey: key, logged: 0,/);
    expect(swift).toMatch(/let rolled = p\.flatMap \{ logToday\(\$0, at: when\) \}/);
    expect(swift).toMatch(/queued: today\.map \{ WidgetLogQueue\.pending\(for: \$0\.dateKey\) \}/);
    expect(swift).toMatch(/let rolled = logToday\(p, at: now\)/);
  });
});

/**
 * T16: a prayer inside a pause is not offered — decided at draw time, by
 * the shared rule (`logPaused`, the `pause` contract fixtures), against the
 * block's own date so a block rolled onto the next day keeps the pause.
 */
describe('both cards skip a paused prayer, at draw time', () => {
  it('android: no tap, not named next, not counted; the rolled block keeps the pauses', () => {
    expect(log).toMatch(/due = isDue\(pr, describesToday, now\) && !paused\(pr\)/);
    expect(log).toMatch(/WidgetPayloadV1\.logPaused\(dateKey, pr\.key, today\.pauses\)/);
    expect(log).toMatch(/!pending\.contains\(pr\.key\) && !paused\(pr\)/);
    expect(log).toMatch(/R\.string\.widget_log_count, logged, loggable\)/);
    expect(support).toMatch(/pauses = block\.pauses/);
    // A tap racing the redraw records nothing; undoing a queued one still works.
    expect(log).toMatch(/!WidgetLogQueue\.pendingFor\(context, date\)\.contains\(prayer\) &&\s*WidgetPayloadV1\.logPaused\(date, prayer, today\?\.pauses\)\s*\) return/);
  });

  it('ios: waiting, not due; the count worked out again; the rolled block keeps the pauses', () => {
    expect(logToday).toMatch(/default: return isDue\(p\) && !isPaused\(p\) \? \.due : \.waiting/);
    expect(logToday).toMatch(/WidgetPayloadV1\.logPaused\(date: t\.dateKey, prayer: p\.key, pauses: t\.pauses\)/);
    expect(logToday).toMatch(/widgetString\("widget_log_count", loggedCount\(t\), loggableCount\(t\)\)/);
    expect(logToday).toMatch(/rolled\.pauses = block\.pauses/);
  });
});

/**
 * Every day of Today's table is one height — today, the days behind and
 * the days ahead, in the full layout and in Minimal's sheet.
 *
 * Measured on the emulator on 2026-12-16, with the Mālikī second times,
 * the night's times, Ishraq and iqamah on, the fourteen pages stood:
 *
 *   an evening in Ramadan, after the card turned   348.95 for tomorrow, 308.57 for the rest
 *   text at 1.3×, an ordinary day                  308.95 for today, 285.33 for the rest
 *   text at 1.3×, in Ramadan                       409.52 for today, 361.90 for the rest
 *   Minimal at 1.3×, in Ramadan                    332.19 behind, 331.43 today, 331.05 ahead
 *
 * and the table changed size — the hero with it — as the days were swiped.
 * After what is pinned here, every one of those is a single number.
 */
import fs from 'fs';
import path from 'path';
import { sourceOf } from '../jest/sourceOf';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '../src/screens/home', f), 'utf8');
const card = sourceOf('src/screens/home/TodayCard.tsx');
const row = read('PrayerRow.tsx');
const strip = read('ExtraTimesStrip.tsx');
const sheet = read('TodayTimesSheet.tsx');
const renderDay = card.slice(card.indexOf('const renderDay = '), card.indexOf('/**\n   * The minimal sheet'));
const sheetRows = card.slice(card.indexOf('const sheetRows = '), card.indexOf('const liveSheetRows'));

describe('every page is laid out as today\'s is', () => {
  it('a day ahead has no check column, and its strips still wrap where today\'s do', () => {
    expect(renderDay.match(/hasCheckColumn=\{loggable\}/g)).toHaveLength(2);
    expect(renderDay).toContain('checkRoomAtEnd={!loggable}');
    // The column's whole width (the slot and its margin), at the strip's end.
    expect(strip).toContain('{!hasCheckColumn && checkRoomAtEnd ? <View style={styles.checkRoom} /> : null}');
    expect(strip).toMatch(/checkSlot: \{ width: LOG_CHECK_SIZE, marginEnd: SPACING\.md \},\s*checkRoom: \{ width: LOG_CHECK_SIZE \+ SPACING\.md \},/);
    // Minimal's sheet: no column on a day with nothing to log, the same width kept.
    expect(sheet).toContain('const checks = rows.some(r => r.log);');
    expect(sheet).toContain('!checks && styles.asideNoChecks');
    expect(sheet).toMatch(/aside: \{[\s\S]{0,160}marginStart: LOG_CHECK_SIZE \+ SPACING\.sm - 3,/);
    expect(sheet).toContain('asideNoChecks: { marginStart: -3, marginEnd: LOG_CHECK_SIZE + SPACING.sm },');
  });

  it('another day keeps the room of today\'s bells, on its rows and in its strips', () => {
    // In the strips only, which wrap: a row's tag stands next to its time
    // on a day with no bell, not beside an empty place where the bell would be.
    expect(renderDay).not.toContain('alertRoom={!isToday}');
    expect(renderDay).toContain('bellRoom: !isToday,');
    expect(row).toMatch(/\) : alertRoom \? \(\s*<View style=\{styles\.lineBox\}>\s*<AlertModeRoom \/>/);
    expect(strip).toMatch(/\) : item\.bellRoom \? \(\s*<View style=\{styles\.bellBox\}>\s*<AlertModeRoom compact \/>/);
  });

  it('a second time that has gone from today keeps its room, unseen and unread', () => {
    expect(renderDay).toMatch(/daruriRowState\([\s\S]{0,260}\) \?\? \{ \.\.\.first, hidden: true \}/);
    expect(renderDay).toContain('daruriHidden={daruriRows[key]?.hidden}');
    expect(renderDay).toContain('hidden: fajrTag.hidden,');
    expect(row.match(/daruriHidden && styles\.held/g)).toHaveLength(2);
    expect(row.match(/\{\.\.\.\(daruriHidden \? HELD : null\)\}/g)).toHaveLength(2);
    expect(row).toMatch(/held: \{ opacity: 0 \}/);
    expect(strip).toContain('lead.hidden && styles.held');
    expect(strip).toContain('accessibilityElementsHidden={lead.hidden}');
    // …and on Minimal's sheet.
    expect(sheetRows).toContain('const state = shown ?? first;');
    expect(sheetRows).toContain('hidden: !shown,');
    expect(sheet).toContain('row.tag.hidden && styles.held');
    expect(sheet).toContain('lead.hidden && styles.held');
  });

  it('the aimed-at dot in a strip takes no width', () => {
    expect(strip).toMatch(/dot: \{ position: 'absolute'/);
  });

  it('no line of the fast is drawn on one day\'s page or above them', () => {
    expect(renderDay).not.toContain('CarriedFastLine');
    expect(card).not.toMatch(/carriedFast|CarriedFastLine/);
    expect(sheetRows).not.toContain('carried');
  });
});

describe('and the list is held to one height', () => {
  it('the tallest page\'s, whichever day is on show', () => {
    expect(card).toMatch(/const tableHeight = useMemo\(\(\) => \{\s*const all = Object\.values\(pageHeights\);\s*return all\.length \? Math\.max\(\.\.\.all\) : undefined;/);
    expect(card).toContain('style={[styles.pager, tableHeight != null && { height: tableHeight }]}');
  });

  it('the plain day that stands in before the pager is its own height, not a kept one', () => {
    // Held to the height kept from the last launch, a stale one showed as
    // a blank band under Isha for the whole launch run (2.45.1 (338), the
    // first launch after a build that measured the page differently).
    expect(card).not.toMatch(/minHeight: tableHeight/);
    expect(card).toMatch(/\) : \(\s*(\/\/[^\n]*\n\s*)+renderDay\(selected\)\s*\)\}/);
  });
});

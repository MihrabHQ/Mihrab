/**
 * Phase 1 of docs/design/redesign-plan.md — the things that were plainly
 * wrong rather than merely dated. Source-text checks, per repo convention.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { todayCardSource } from './fixtures/todayCardSource';
import { sourceOf } from '../jest/sourceOf';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('Today', () => {
  const card = todayCardSource();
  const home = sourceOf('src/screens/HomeScreen.tsx');
  const panel = read('src/screens/home/DataStatsPanel.tsx');

  it('keeps diagnostics out of the hero and in the data panel', () => {
    expect(card).not.toMatch(/home\.updatedAt|home\.daysStored|dataStatus/);
    expect(home).not.toMatch(/dataStatus|getCacheStatus/);
    expect(panel).toContain("t('dataStats.lastUpdated')");
  });

  it('names the target in sentence case, not an uppercase overline', () => {
    const eyebrow = /heroEyebrow:\s*\{[^}]*\}/.exec(card)?.[0] ?? '';
    expect(eyebrow).not.toContain('uppercase');
    expect(eyebrow).not.toContain('letterSpacing');
  });

  it('marks a logged fact with a ring or a tick, never a cross', () => {
    const summary = read('src/screens/home/TodaySummary.tsx');
    // Rendered glyphs only — the comment that records the old cross may
    // keep it.
    const rendered = summary.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(rendered).not.toContain('✕');
    // Out of the five, less any excused (docs/ramadan-excused-plan.md §4.6).
    expect(summary).toContain('const total = LOGGABLE_PRAYERS - excused;');
    expect(summary).toContain('fraction={total > 0 ? logged / total : 1}');
    expect(summary).toMatch(/strokeDasharray/);
  });
});

describe('the Quran tab', () => {
  const src = sourceOf('src/screens/QuranScreen.tsx');
  // The live plan's card is its own component on the tab; starting one
  // is a sheet over it.
  const khatmah = read('src/screens/quran/KhatmahCard.tsx');

  it('shows the doors once, at the top — and nowhere else (#41)', () => {
    // The reading marker and the bookmarks are one card of rows, from the
    // selector Home draws from; the khatmah's own way back is its row.
    expect(src.match(/<ContinueCard/g)).toHaveLength(1);
    expect(src).toContain('state={doors}');
    expect(src).not.toContain('<ResumeDoors');
    expect(src).not.toContain("t('quran.lastReadRow'");
    expect(src).not.toContain("t('quran.khatmahContinue'");
    expect(khatmah).not.toContain('<ResumeDoors');
    expect(khatmah).not.toContain("t('quran.khatmahContinue'");
  });

  it('keeps the tab to the doors, one khatmah row and the tabs', () => {
    // The whole khatmah card, the verse of the day for everyone, and the
    // companion-text card were a wall above the surah list.
    expect(src).not.toContain("t('quran.khatmahMore'");
    expect(src).not.toContain("t('quran.companionTitle'");
    expect(src).not.toContain("t('quran.khatmahIntro'");
    // One order, whatever is running (quranTabToday.test.tsx draws it).
    const order = ['<TodayCard', '<ContinueCard', '<TilawahRow />', '<QuranDoors', '<QuranShelf', '<AyahOfDay', '{tabsRow(false)}'];
    const at = order.map(x => src.indexOf(x, src.indexOf('const cards = (')));
    expect(at.every(n => n > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    // The question about sync stands in the page: over it, it hid the first door.
    expect(src.slice(src.indexOf('const cards = ('), src.indexOf('const headerFor = ('))).toContain('<SyncHint');
    // None of them waits on another: only what is IN them changes.
    expect(src).toMatch(/\n +<TilawahRow \/>\n/);
  });

  it('has the ✓ and a "more" on the khatmah row, and the rest behind it', () => {
    const start = khatmah.indexOf('<DayRow');
    const end = khatmah.indexOf('{/* Khatmah reset menu', start);
    expect(start).toBeGreaterThan(0);
    const row = khatmah.slice(start, end);
    expect(row).toContain("t('quran.khatmahMore'");
    expect(row).toContain('onPress={finishKhatmahPortion}');
    expect(row).not.toContain('khatmahPrevDay');
    expect(row).not.toContain('khatmahPageProgress');
    expect(khatmah.slice(end)).toContain("t('quran.khatmahPageProgress'");
  });

  it('keeps "Previous day" reachable, in the menu', () => {
    const menu = khatmah.slice(khatmah.indexOf('Khatmah reset menu'));
    expect(menu).toContain("t('quran.khatmahPrevDay'");
    expect(menu).toContain('stepKhatmahBack()');
  });

  it('speaks in the accent only — no cyan, no gold on this screen', () => {
    expect(src).not.toMatch(/KHATMAH_COLOR|KHATMAH_EXTRA_COLOR/);
    expect(khatmah).not.toMatch(/KHATMAH_COLOR|KHATMAH_EXTRA_COLOR/);
  });
});

describe('Duas', () => {
  const src = read('src/screens/DuasScreen.tsx');
  it('has one way back — the arrow at the top of the page, pointed at the index', () => {
    expect(src).not.toContain('styles.backRow');
    // No title bar on a tab: the arrow and the category name are the
    // page's own first row, drawn only inside a category.
    // The arrow and the category name are the page's own bar, drawn only
    // inside a category. It is no longer the list's first ROW — it is
    // pinned above the list so it cannot scroll out of reach (#45) — but
    // it is still one bar, still conditional, and still the only way
    // back. The arrow is the first thing in it; what it now sits in is a
    // slot, because the far side of the bar holds a control.
    expect(src).toMatch(
      /\{open !== null \? \([\s\S]{0,400}?<View style=\{styles\.categoryBar\}>\s*<View style=\{\[styles\.categoryBarSide, styles\.categoryBarSideStart\]\}>[^<]*<TabBackButton/,
    );
    expect(src.match(/<TabBackButton/g) ?? []).toHaveLength(1);
    expect(src).not.toContain('setOptions');
  });

  it('carries the text-size control opposite the arrow, not down the list', () => {
    // It used to be the first thing in the list, under the title — so on
    // the morning adhkār a reader who wanted the meaning larger had to
    // scroll back to the top to reach it. Same walk the arrow was pinned
    // out here to save. The far side of the bar was a fixed spacer doing
    // nothing but centring the title; the control does that job now.
    const bar = src.slice(
      src.indexOf('<View style={styles.categoryBar}>'),
      src.indexOf('</CenteredColumn>', src.indexOf('<View style={styles.categoryBar}>')),
    );
    expect(bar).toMatch(
      /categoryBarSideEnd\]\}>\s*<TextSizeStepper \/>/,
    );
    expect(src.match(/<TextSizeStepper/g) ?? []).toHaveLength(1);
    expect(src).not.toContain('categoryBarSpacer');
  });
});

describe('the new strings exist in every locale', () => {
  const locales = ['en', 'sv', 'ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ru', 'tr', 'ur', 'zh'];
  it.each(locales)('%s', l => {
    const j = JSON.parse(read(`src/i18n/locales/${l}.json`));
    expect(typeof j.quran.khatmahMore).toBe('string');
    expect(typeof j.quran.khatmahPrevDayHelp).toBe('string');
    expect(j.quran.lastReadRow).toContain('{{page}}');
  });
});

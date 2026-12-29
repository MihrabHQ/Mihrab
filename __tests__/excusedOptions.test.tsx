/**
 * Excused days in the Log's options — the switch, starting and ending a
 * period, the periods — and the slot picker's limits, rendered
 * (docs/ramadan-excused-plan.md §4.6, T13). Starting and ending used to be
 * a row on the Log page; they are rows in the ⋯ sheet now, and the sheet
 * scrolls.
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestRenderer } from '../jest/tree';
import { Text } from 'react-native';

jest.mock('../src/hooks/useDateTimeLabel', () => ({ useDateTimeLabel: () => (at: string | number | Date) => String(at) }));
jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: {
      isDark: false,
      bg: '#FFFFFF',
      card: '#F5F5F5',
      text: '#111111',
      muted: '#666666',
      border: '#DDDDDD',
      accent: '#0F5132',
      accentBg: '#E7F0EB',
      accentSolid: '#0F5132',
      onAccent: '#FFFFFF',
      controlBg: '#EEEEEE',
      danger: '#B00020',
    },
  }),
}));
jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({
    t: (k: string, d?: unknown) => {
      if (typeof d === 'string') return d;
      const o = d as { defaultValue?: string; [k: string]: unknown } | undefined;
      let s = o?.defaultValue ?? k;
      for (const [key, v] of Object.entries(o ?? {})) s = s.replace(`{{${key}}}`, String(v));
      return s;
    },
    i18n: { language: 'en' },
  }),
}));
// The sheet's own chrome is not what is under test: its children are.
// Mirror UIKit's `onDismiss` when `visible` flips from true to false so
// iOS deferred `then(...)` actions run after dismissal.
let lastModalOnDismiss: (() => void) | undefined;
jest.mock('../src/responsive/ResponsiveModal', () => {
  const React = require('react');
  return {
    ResponsiveModal: ({
      visible,
      onDismiss,
      children,
    }: {
      visible: boolean;
      onDismiss?: () => void;
      children: React.ReactNode;
    }) => {
      const prev = React.useRef(visible);
      lastModalOnDismiss = onDismiss;
      React.useEffect(() => {
        if (prev.current && !visible) onDismiss?.();
        prev.current = visible;
      }, [visible, onDismiss]);
      return visible ? children : null;
    },
  };
});

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: () => {},
  useNavigation: () => ({ navigate: () => {} }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../src/responsive/breakpoints', () => ({ useBreakpoint: () => 'compact' }));
jest.mock('../src/sync/folderAccess', () => ({ hasFolderPicker: () => false }));
jest.mock('../src/sync/runSync', () => ({ syncIsReady: async () => false, runSyncNow: async () => null }));
jest.mock('../src/practice/PracticeStrip', () => ({ StripLegend: () => null }));

import { ScrollView } from 'react-native';
import { LogOptionsSheet, type ExcusedOptions } from '../src/screens/log/LogOptionsSheet';
import { ExcusedSlotPicker } from '../src/screens/log/ExcusedSlotPicker';
import type { ExcusedPeriod } from '../src/excused/excused';
import { sourceOf } from '../jest/sourceOf';

function texts(r: ReactTestRenderer): string[] {
  return r.root.findAllByType(Text).map(t => [].concat(t.props.children as never).join(''));
}

describe('excused days in the options sheet', () => {
  const open: ExcusedPeriod = {
    id: 'open',
    from: { date: '2026-12-01', prayer: 'Asr' },
    to: null,
    updatedAt: '2026-12-01T12:00:00.000Z',
  };
  const past: ExcusedPeriod = {
    id: 'past',
    from: { date: '2026-11-25', prayer: 'Asr' },
    to: { date: '2026-11-27', prayer: 'Asr' },
    updatedAt: '2026-11-28T12:00:00.000Z',
  };
  const options = (patch: Partial<ExcusedOptions> = {}): ExcusedOptions => ({
    enabled: true,
    thisDeviceOnly: false,
    pauseAlerts: false,
    checkInDays: 7,
    openPeriod: null,
    periods: [],
    onStartNow: jest.fn(),
    onStartEarlier: jest.fn(),
    onEndNow: jest.fn(),
    onEndEarlier: jest.fn(),
    onEnabled: jest.fn(),
    onThisDeviceOnly: jest.fn(),
    onPauseAlerts: jest.fn(),
    onCheckIn: jest.fn(),
    onEdit: jest.fn(),
    onAdd: jest.fn(),
    ...patch,
  });
  async function sheet(excused: ExcusedOptions) {
    const onClose = jest.fn();
    let r!: ReactTestRenderer;
    const render = (visible: boolean) => (
      <LogOptionsSheet
        visible={visible}
        onClose={() => {
          onClose();
          // Simulate parent closing the modal, which fires UIKit's onDismiss.
          lastModalOnDismiss?.();
        }}
        disabled={false}
        onMarkAllOnTime={() => {}}
        onBackfill={() => {}}
        onMonthFill={() => {}}
        onReset={() => {}}
        excused={excused}
        reminderOn={false}
        onReminderChange={() => {}}
      />
    );
    await act(async () => {
      r = create(render(true));
    });
    return { r, onClose };
  }
  const press = async (r: ReactTestRenderer, id: string) =>
    act(async () => r.root.find(n => n.props.testID === id && typeof n.props.onPress === 'function').props.onPress());
  const has = (r: ReactTestRenderer, id: string) => r.root.findAll(n => n.props.testID === id).length > 0;

  it('off: only the switch — nothing to start or end, no periods', async () => {
    const { r } = await sheet(options({ enabled: false, periods: [past] }));
    const shown = texts(r).join(' | ');
    expect(shown).toContain('Excused days');
    expect(shown).not.toMatch(/Excused from now|Started earlier|End\b|Add a past period|November 25/);
  });

  it('on, none open: "Excused from now" and "Started earlier…"; each closes the sheet, then acts', async () => {
    const o = options();
    const { r, onClose } = await sheet(o);
    expect(has(r, 'excused-start-now')).toBe(true);
    expect(has(r, 'excused-start-earlier')).toBe(true);
    expect(has(r, 'excused-end-now')).toBe(false);
    await press(r, 'excused-start-now');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(o.onStartNow).toHaveBeenCalledTimes(1);
    await press(r, 'excused-start-earlier');
    expect(o.onStartEarlier).toHaveBeenCalledTimes(1);
  });

  it('on, one open: since when (tap to change it), "End" and "Ended earlier…"; the open one is not listed twice', async () => {
    const o = options({ openPeriod: open, periods: [past] });
    const { r } = await sheet(o);
    const shown = texts(r);
    expect(shown.filter(x => /^Excused since .*1.*, Asr$/.test(x))).toHaveLength(1);
    expect(shown.filter(x => /– now$/.test(x))).toHaveLength(0);
    expect(shown.some(x => /November 25.*–.*November 27/.test(x) || /25.*Asr – .*27.*Asr/.test(x))).toBe(true);
    expect(has(r, 'excused-start-now')).toBe(false);
    await press(r, 'excused-on');
    expect(o.onEdit).toHaveBeenCalledWith('open');
    await press(r, 'excused-end-now');
    expect(o.onEndNow).toHaveBeenCalledTimes(1);
    await press(r, 'excused-end-earlier');
    expect(o.onEndEarlier).toHaveBeenCalledTimes(1);
  });

  it('scrolls: the rows sit in a scroll view, the title and Close outside it', async () => {
    const { r } = await sheet(options({ openPeriod: open, periods: [past] }));
    const scroll = r.root.findByType(ScrollView);
    const inside = scroll.findAllByType(Text).map(t => [].concat(t.props.children as never).join(''));
    expect(inside.join(' ')).toContain('Ended earlier…');
    expect(inside).not.toContain('Options');
    expect(inside).not.toContain('Close');
    expect(texts(r)).toContain('Close');
  });

  it('an answered period says what it excuses under its dates; an unasked one says nothing', async () => {
    const { r } = await sheet(
      options({ openPeriod: { ...open, scope: 'fast' }, periods: [{ ...past, scope: 'prayer' }] }),
    );
    const shown = texts(r);
    expect(shown).toContain('Fasting only');
    expect(shown).toContain('Prayer only');
    const plain = await sheet(options({ openPeriod: open, periods: [past] }));
    expect(texts(plain.r).join(' ')).not.toMatch(/Prayer only|Fasting only|Prayer and fasting/);
  });

  it('has the alert pause, off as stored, and says what it does', async () => {
    const o = options();
    const { r } = await sheet(o);
    const row = r.root.find(n => n.props.testID === 'excused-pause-alerts' && n.props.title !== undefined);
    expect(row.props.title).toBe('Pause prayer alerts while excused');
    expect(row.props.subtitle).toBe('excused.pauseAlertsHelp');
    const sw = r.root.findAll(n => n.props.accessibilityLabel === 'Pause prayer alerts while excused' && typeof n.props.onValueChange === 'function')[0];
    expect(sw.props.value).toBe(false);
    await act(async () => sw.props.onValueChange(true));
    expect(o.onPauseAlerts).toHaveBeenCalledWith(true);
    // Not there while the feature is off.
    const off = await sheet(options({ enabled: false }));
    expect(off.r.root.findAll(n => n.props.testID === 'excused-pause-alerts')).toHaveLength(0);
  });

  it('names no reason and no person', async () => {
    const { r } = await sheet(options({ openPeriod: open, periods: [past] }));
    expect(texts(r).join(' ')).not.toMatch(/\b(she|her|period of|menstru|nifas|hayd)\b/i);
  });
});

describe('the picker', () => {
  const current = { date: '2026-12-01', prayer: 'Asr' as const };
  async function open(props: Partial<React.ComponentProps<typeof ExcusedSlotPicker>>) {
    const onPick = jest.fn();
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(
        <ExcusedSlotPicker
          visible
          kind="start"
          initial={current}
          current={current}
          other={null}
          onPick={onPick}
          onClose={() => {}}
          {...props}
        />,
      );
    });
    return { r, onPick };
  }
  const save = (r: ReactTestRenderer) => r.root.find(n => n.props.testID === 'excused-save' && 'disabled' in n.props);
  const refusal = (r: ReactTestRenderer) =>
    [].concat(r.root.find(n => n.props.testID === 'excused-refusal' && n.type === Text).props.children as never).join('');

  it('takes the current prayer', async () => {
    const { r, onPick } = await open({});
    expect(save(r).props.disabled).toBe(false);
    await act(async () => save(r).props.onPress());
    expect(onPick).toHaveBeenCalledWith(current);
  });

  it('refuses a start in the future, says why, and cannot save it', async () => {
    const { r, onPick } = await open({ initial: { date: '2026-12-01', prayer: 'Isha' } });
    expect(refusal(r)).toBe('That prayer has not come yet.');
    expect(save(r).props.disabled).toBe(true);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('refuses a slot that would overlap another period, naming it, and cannot save it', async () => {
    const clash = {
      id: 'past',
      from: { date: '2026-11-28', prayer: 'Fajr' as const },
      to: { date: '2026-12-01', prayer: 'Maghrib' as const },
      updatedAt: 'x',
    };
    const { r, onPick } = await open({ overlap: () => clash });
    expect(refusal(r)).toMatch(/^That would overlap another period: .*November 28.*Fajr – .*December 1.*Maghrib\.$/);
    expect(save(r).props.disabled).toBe(true);
    expect(onPick).not.toHaveBeenCalled();
    // Without one, the same slot saves.
    const ok = await open({ overlap: () => null });
    expect(save(ok.r).props.disabled).toBe(false);
  });

  it('will not step past today', async () => {
    const { r } = await open({});
    const next = r.root.find(n => n.props.testID === 'excused-day-next' && 'disabled' in n.props);
    expect(next.props.disabled).toBe(true);
  });

  it('refuses an end before the start', async () => {
    const { r } = await open({
      kind: 'end',
      initial: { date: '2026-11-28', prayer: 'Fajr' },
      other: { date: '2026-11-28', prayer: 'Dhuhr' },
    });
    expect(refusal(r)).toBe('The end must come after the start.');
    expect(save(r).props.disabled).toBe(true);
    // One day later is fine.
    await act(async () => r.root.find(n => n.props.testID === 'excused-day-next' && 'disabled' in n.props).props.onPress());
    expect(save(r).props.disabled).toBe(false);
  });
});

describe('the Excused chip on a prayer row', () => {
  const { ExcusedChip } = require('../src/screens/log/ExcusedChip');
  const palette = { text: '#111111', muted: '#666666', border: '#DDDDDD', accentBg: '#E7F0EB' };
  const chip = (excused: boolean, inPeriod: boolean, onPress = jest.fn()) => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<ExcusedChip prayer="Asr" excused={excused} inPeriod={inPeriod} palette={palette} onPress={onPress} />);
    });
    const button = r.root.find(n => n.props.testID === 'excused-chip-Asr' && n.props.accessibilityRole === 'button');
    return { r, button, onPress };
  };

  it('outside a period: one word, and its label says it starts a period at this prayer', () => {
    const { r, button, onPress } = chip(false, false);
    expect(r.root.findAllByType(Text).map(n => [n.props.children].flat().join('')).join('')).toBe('+ Excused');
    expect(button.props.accessibilityLabel).toBe('Start an excused period at prayer.Asr');
    expect(button.props.accessibilityState).toEqual({ selected: false });
    act(() => button.props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('excused: selected, and its label says it opens the period', () => {
    const { r, button } = chip(true, true);
    expect(r.root.findAllByType(Text).map(n => [n.props.children].flat().join('')).join('')).toBe('Excused');
    expect(button.props.accessibilityState).toEqual({ selected: true });
    expect(button.props.accessibilityLabel).toBe('prayer.Asr is in an excused period. Open it');
  });

  it('logged inside a period: not filled, but still opens the period', () => {
    const { button } = chip(false, true);
    expect(button.props.accessibilityState).toEqual({ selected: false });
    expect(button.props.accessibilityLabel).toMatch(/Open it$/);
  });

  it('the Log shows it only while the feature is on, opens a period it falls in, and starts one on the row', () => {
    const read = (f: string): string => require('fs').readFileSync(require('path').join(__dirname, f), 'utf8');
    // The Log's controls, and the flow they call into (shared with Today).
    const src = sourceOf('src/screens/LogScreen.tsx') + read('../src/screens/log/useExcusedFlow.tsx');
    // Not on a prayer inside a "fasting only" period: it does not excuse
    // the prayer, and no other period can start there. Its fast's line opens it.
    expect(src).toMatch(/excusedStore\.enabled && \(inPeriod \? excusesPrayer\(inPeriod\) : !notYet\) \? \(\s*<ExcusedChip/);
    expect(src).toMatch(/excusesFast\(p\) && touchesDay\(p, selected\)/);
    expect(src).toMatch(/onPress=\{\(\) => dayFastPeriod && excusedFlow\.openPeriodSheet\(dayFastPeriod\.id, null\)\}/);
    // …with the prayer it was tapped on, so its sheet can end the period there.
    expect(src).toMatch(/if \(periodId\) excusedFlow\.openPeriodSheet\(periodId, slot\);\s*else excusedFlow\.startAt\(slot\);/);
    // A period after this prayer: a past one starting here, its end asked next.
    expect(src).toMatch(/const later = livePeriods\(store\.periods\)\.some\(p => compareSlots\(p\.from, slot\) > 0\);/);
    expect(src).toMatch(/purpose: later \? 'add-start' : 'on',\s*initial: slot,/);
    // In Ramadan the question comes first: a changed period not yet asked
    // holds the fasts offer back until it is answered (or dismissed).
    expect(src).toMatch(/needsScope\(p, ramadanOpts, today\) && !scopeDismissed\.current\.has\(p\.id\),\s*\);\s*if \(next\.enabled && unasked\) \{\s*\/\/[^\n]*\n\s*for \(const id of ids\) offerAfterScope\.current\.add\(id\);\s*return;/);
    // Asked only on the focused Log, and never over another sheet.
    expect(src).toMatch(/if \(!store\.enabled \|\| scopeAsk \|\| slotPick \|\| editingPeriod \|\| offeredFasts \|\| busy\) return;/);
    expect(src).toMatch(/\(input\.askWhenDue \|\| waiting\.has\(p\.id\)\) &&/);
    expect(src).toMatch(/askWhenDue: useIsFocused\(\),/);
    // And not while a change is still being written and offered: every change counts itself in and out.
    expect(src).toMatch(/setBusy\(n => n \+ 1\);\s*try \{\s*await offerAfter\(change, which\);\s*\} finally \{\s*setBusy\(n => n - 1\);/);
    // Handled before the sheet closes, so it is not asked twice while the answer is written.
    expect(src).toMatch(/\(id: string, scope: ExcusedScope \| null\) => \{(?:\s*\/\/[^\n]*)*\s*scopeDismissed\.current\.add\(id\);\s*setScopeAsk\(null\);/);
    // The answer is written, then the offer runs for the held periods and this one.
    expect(src).toMatch(/void afterChange\(setExcusedScope\(id, scope\), \(\) => \[\.\.\.new Set\(\[\.\.\.pending, id\]\)\]\);/);
    // The period's sheet can change the answer, only when it reaches Ramadan.
    expect(src).toMatch(/\.\.\.\(periodInRamadan\(p, ramadanOpts, today\)\s*\?\s*\[\s*\{\s*id: 'scope'/);
    // The picker is told what would overlap.
    expect(src).toMatch(/overlap=\{s => slotConflict\(store\.periods, slotPick, s\)\}/);
  });
});

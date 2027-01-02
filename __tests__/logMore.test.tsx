/**
 * The long press on a check, what the check says of it, and the notice a log
 * brings (`LogCheck`, `LogMoreSheet`, `moments/MomentNotice`).
 */
import * as React from 'react';
import { act, create } from '../jest/tree';
import { LogCheck } from '../src/screens/home/LogCheck';
import { LogMoreSheet } from '../src/screens/home/LogMoreSheet';
import type { LogMore, LogMoreActions } from '../src/screens/home/useLogMore';
import { NOTHING_LOGGED, MOMENT_DUAS, type LogChange } from '../src/moments/moments';
import { MomentNotice } from '../src/moments/MomentNotice';
import { _resetMoments, MOMENT_MS, showMoment, shownMoment } from '../src/moments/momentStore';
import type { AppPalette } from '../src/theme/appPalette';
import { REWARDS } from '../src/moments/rewards';

jest.mock('react-i18next', () => {
  const t = (k: string, o?: { what?: string; done?: number; total?: number }) =>
    o?.what ? `${k}:${o.what}` : o?.total ? `${o.done}/${o.total}` : k;
  return { initReactI18next: { type: '3rdParty', init: () => {} }, useTranslation: () => ({ t, i18n: { language: 'en' } }) };
});

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({ palette: new Proxy({}, { get: (_t, k) => String(k) }), isDark: false }),
}));
jest.mock('../src/hooks/useReadingText', () => ({ useReadingText: () => ({ style: () => ({ fontSize: 20, lineHeight: 40 }) }) }));

type Tree = ReturnType<typeof create>;
let tree: Tree | undefined;
const show = (el: React.ReactElement): Tree => {
  act(() => void (tree ? tree.update(el) : (tree = create(el))));
  return tree!;
};
beforeEach(() => void jest.useFakeTimers());
afterEach(() => {
  if (tree) act(() => tree!.unmount());
  tree = undefined;
  act(() => _resetMoments());
  jest.useRealTimers();
});
const withRole = (role: string) =>
  tree!.root.findAll(n => n.props.accessibilityRole === role && typeof n.props.onPress === 'function');
const labelled = (label: string) => withRole('checkbox').find(n => n.props.accessibilityLabel === label)!;

describe('the check', () => {
  const check = (p: Partial<React.ComponentProps<typeof LogCheck>> = {}) => (
    <LogCheck status="on-time" phase="in-window" ready palette={{ accentSolid: 'green', onAccent: 'white', muted: 'grey', bg: 'paper' } as unknown as AppPalette} prayerLabel="Dhuhr" onPress={() => {}} {...p} />
  );

  it('opens on a long press, and for a screen reader by an action', () => {
    const more = jest.fn();
    show(check({ onLongPress: more }));
    const box = tree!.root.findAll(n => n.props.accessibilityRole === 'checkbox' && n.props.onLongPress)[0]!;
    box.props.onLongPress();
    expect(box.props.accessibilityActions).toEqual([{ name: 'longpress', label: 'moments.more' }]);
    box.props.onAccessibilityAction({ nativeEvent: { actionName: 'longpress' } });
    expect(more).toHaveBeenCalledTimes(2);
  });

  it('says that the sunnah is logged, and shows it', () => {
    show(check({ sunnah: 'all' }));
    expect(tree!.root.findAll(n => n.props.testID === 'log-check-sunnah').length).toBeGreaterThan(0);
    expect(tree!.root.findAll(n => /moments\.sunnahLogged/.test(String(n.props.accessibilityLabel))).length).toBeGreaterThan(0);
    show(check({ sunnah: 'none' }));
    expect(tree!.root.findAll(n => n.props.testID === 'log-check-sunnah')).toHaveLength(0);
  });
});

describe('the sheet', () => {
  const acts = () => ({
    close: jest.fn(), mark: jest.fn(), setOwnSunnah: jest.fn(), toggleDuha: jest.fn(),
    toggleWitr: jest.fn(), setQiyam: jest.fn(), toggleFast: jest.fn(), logNext: jest.fn(),
  });
  const more = (p: Partial<LogMore> = {}): LogMore => ({
    prayer: 'Dhuhr', offset: 0, state: NOTHING_LOGGED, phase: 'in-window', answers: [], sunnahOf: 2,
    duha: false, night: false, fast: false, next: ['prayer', 'sunnah'], ...p,
  });
  const sheet = (m: LogMore, a = acts()) => {
    show(<LogMoreSheet actions={{ more: m, ...a } as unknown as LogMoreActions} day="Today" />);
    return a;
  };

  it('logs both in one press', () => {
    const a = sheet(more());
    const main = tree!.root.findAll(n => n.props.testID === 'log-more-next' && typeof n.props.onPress === 'function')[0]!;
    act(() => main.props.onPress());
    expect(a.logNext).toHaveBeenCalled();
  });

  it('takes either back where both are logged', () => {
    const a = sheet(more({ state: { ...NOTHING_LOGGED, fard: 'on-time', sunnah: 2 }, next: [] }));
    expect(tree!.root.findAll(n => n.props.testID === 'log-more-next')).toHaveLength(0);
    act(() => labelled('prayer.Dhuhr').props.onPress());
    expect(a.mark).toHaveBeenCalledWith({ status: null });
    const two = tree!.root.findAll(n => n.props.label === '2/2')[0]!;
    act(() => two.props.onPress());
    expect(a.setOwnSunnah).toHaveBeenCalledWith(0);
  });

  it('says the prayer with the congregation where it is not logged yet', () => {
    const a = sheet(more());
    act(() => labelled('moments.congregation').props.onPress());
    expect(a.mark).toHaveBeenCalledWith({ status: 'on-time', congregation: true });
  });

  it('offers no sunnah with Asr, and the night’s prayers with Isha alone', () => {
    sheet(more({ prayer: 'Asr', sunnahOf: 0, next: ['prayer'] }));
    expect(labelled('sunnah.short')).toBeUndefined();
    expect(labelled('sunnah.witr')).toBeUndefined();
    const a = sheet(more({ prayer: 'Isha', sunnahOf: 1, night: true }));
    act(() => labelled('sunnah.witr').props.onPress());
    expect(a.toggleWitr).toHaveBeenCalled();
  });
});

describe('the notice', () => {
  const change: LogChange = {
    prayer: 'Dhuhr', before: NOTHING_LOGGED, after: { ...NOTHING_LOGGED, fard: 'on-time', sunnah: 1 },
    friday: false, ishaBeforeInCongregation: false, breakingFast: false, fastDay: null,
  };
  const says = async () => {
    show(<MomentNotice readerOn={false} />);
    await act(async () => {
      showMoment(change);
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
  };
  const has = (id: string) => tree!.root.findAll(n => n.props.testID === id).length > 0;

  it('goes by itself while it is closed', async () => {
    await says();
    expect(has('moment-pill')).toBe(true);
    act(() => void jest.advanceTimersByTime(MOMENT_MS + 10));
    expect(shownMoment()).toBeNull();
    act(() => void jest.advanceTimersByTime(600));
    expect(has('moment-pill')).toBe(false);
  });

  it('stays once it is opened, and is closed by hand', async () => {
    await says();
    const pill = tree!.root.findAll(n => n.props.testID === 'moment-pill' && typeof n.props.onPress === 'function')[0]!;
    act(() => pill.props.onPress());
    act(() => void jest.advanceTimersByTime(MOMENT_MS * 4));
    expect(has('moment-card')).toBe(true);
    // Its source opens the hadith it is from.
    const source = tree!.root.findAll(n => n.props.testID === 'moment-source' && typeof n.props.onPress === 'function')[0]!;
    act(() => source.props.onPress());
    expect(mockNavigate).toHaveBeenCalledWith('HadithReader', expect.objectContaining({ id: expect.stringMatching(/^b:\w+:\d+$/) }));
    const close = withRole('button').find(n => n.props.accessibilityLabel === 'common.close')!;
    act(() => close.props.onPress());
    act(() => void jest.advanceTimersByTime(600));
    expect(has('moment-card')).toBe(false);
  });
});

it('has the meaning of every dua and every reward in all thirteen languages', () => {
  const words = (l: string) => require(`../src/i18n/locales/${l}.json`);
  const en = words('en');
  for (const l of ['ar', 'bn', 'de', 'en', 'es', 'fr', 'hi', 'id', 'ru', 'sv', 'tr', 'ur', 'zh']) {
    const w = words(l);
    for (const id of MOMENT_DUAS) {
      expect(typeof w.duas[id].translation).toBe('string');
      if (l !== 'en') expect(w.duas[id].translation).not.toBe(en.duas[id].translation);
    }
    for (const id of Object.keys(REWARDS)) expect(w.moments.reward[id].length).toBeGreaterThan(5);
  }
  // Arabic reads the hadith itself.
  for (const [id, r] of Object.entries(REWARDS)) expect(words('ar').moments.reward[id]).toBe(r.arabic);
});

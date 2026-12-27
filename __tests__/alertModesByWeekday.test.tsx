/**
 * What a prayer sounds like on one day of the week (asked for by email, Dec
 * 2026: ʿAṣr silent on Fridays, prayed at the mosque after Jumuʿah).
 *
 * The choice is kept in the same map as every day's (`Asr@5`), so what is
 * held here is what reads it: the schedule, the home row's press, the adhan's
 * voice, the Live Activity, and the page it is made on. 14 June 2026 is a
 * Sunday, so its Friday is the 19th.
 */
import { fireEvent } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { renderApp, screen } from '../jest/render';
import notifee from '../src/native/Alerts';
import { syncPrayerNotifications } from '../src/notifications/prayerNotifications';
import { PrayerSoundsSettingsScreen } from '../src/screens/settings/pages/PrayerSoundsSettingsScreen';
import { anyRowSetToAdhan, withoutAdhan } from '../src/settings/adhanVoice';
import {
  alertModeFor,
  coerceAlertModes,
  dayExceptions,
  modeOnDays,
  cycleAlertModePatch,
  hasDayModes,
  weekdayOf,
  withDayMode,
  withoutDayModes,
  type AlertModeMap,
} from '../src/settings/alertModes';
import type { TimingsMap } from '../src/types/prayer';

jest.mock('../src/native/CustomAdhan', () => ({
  ...jest.requireActual('../src/native/CustomAdhan'),
  ensureAlarmAdhanChannel: jest.fn((id: string) => Promise.resolve(id)),
}));

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: () => {}, goBack: () => {}, setOptions: () => {}, addListener: () => () => {}, getState: () => ({ index: 0, routes: [] }) }),
  useFocusEffect: () => {},
  useIsFocused: () => true,
  useRoute: () => ({ key: 'sounds', name: 'SettingsPrayerSounds', params: undefined }),
}));

const FRIDAY = 5;

describe('the map', () => {
  it('a weekday’s own choice is that day’s alone', () => {
    const modes: AlertModeMap = { 'Asr@5': 'silent' };
    expect(alertModeFor('Asr', modes, true, FRIDAY)).toBe('silent');
    expect(alertModeFor('Asr', modes, true, 4)).toBe('adhan');
    expect(alertModeFor('Asr', modes, true)).toBe('adhan');
    expect(alertModeFor('Dhuhr', modes, true, FRIDAY)).toBe('adhan');
  });

  it('choosing what it is every day puts the day back to following', () => {
    const own = withDayMode('Asr', FRIDAY, 'silent', { Asr: 'notification' }, true);
    expect(own).toEqual({ Asr: 'notification', 'Asr@5': 'silent' });
    expect(withDayMode('Asr', FRIDAY, 'notification', own, true)).toEqual({ Asr: 'notification' });
    expect(withoutDayModes(FRIDAY, { ...own, 'Fajr@1': 'silent' })).toEqual({ Asr: 'notification', 'Fajr@1': 'silent' });
  });

  it('several days: one answer where they agree, and which day has what where they do not', () => {
    const modes: AlertModeMap = { 'Asr@5': 'silent', 'Asr@1': 'silent', 'Asr@0': 'notification' };
    expect(modeOnDays('Asr', [1, 5], modes, true)).toBe('silent');
    expect(modeOnDays('Asr', [4, 5], modes, true)).toBeNull();
    expect(dayExceptions('Asr', modes, true, [1, 2, 3, 4, 5, 6, 0])).toEqual([
      { mode: 'notification', days: [0] },
      { mode: 'silent', days: [1, 5] },
    ]);
    // A day's own that is what every day is, after every day was changed to it, is no exception.
    expect(dayExceptions('Asr', { ...modes, Asr: 'silent' }, true, [5])).toEqual([]);
  });

  it('storage: only a prayer, a real weekday and a mode', () => {
    expect(coerceAlertModes({ 'Asr@5': 'silent', 'Asr@7': 'silent', 'Sunrise@5': 'silent', 'Isha@0': 'loud' })).toEqual({ 'Asr@5': 'silent' });
  });

  it('a date’s weekday is the date’s, whatever the zone', () => {
    expect(weekdayOf('2026-06-19')).toBe(FRIDAY);
    expect(weekdayOf('2026-03-29')).toBe(0);
  });
});

describe('the home row’s press', () => {
  it('changes the day’s own choice where there is one, all the way round', () => {
    let modes: AlertModeMap = { 'Asr@5': 'silent' };
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      modes = cycleAlertModePatch('Asr', alertModeFor('Asr', modes, true, FRIDAY), modes, true, FRIDAY).prayerAlertModes;
      seen.push(alertModeFor('Asr', modes, true, FRIDAY));
    }
    expect(seen).toEqual(['adhan', 'notification', 'silent', 'adhan']);
    expect(modes.Asr).toBeUndefined();
  });

  it('and every day’s where there is not', () => {
    expect(cycleAlertModePatch('Asr', 'adhan', { 'Asr@5': 'silent' }, true, 4).prayerAlertModes).toEqual({ 'Asr@5': 'silent', Asr: 'notification' });
  });
});

it('the adhan’s voice counts a day set to Adhan, and turning the adhan off reaches it', () => {
  expect(anyRowSetToAdhan({ 'Maghrib@5': 'adhan' })).toBe(true);
  expect(withoutAdhan({ 'Maghrib@5': 'adhan', 'Asr@5': 'silent' }).prayerAlertModes).toEqual({ 'Maghrib@5': 'notification', 'Asr@5': 'silent' });
  expect(hasDayModes({ Asr: 'silent' })).toBe(false);
});

describe('the schedule', () => {
  const ORIGINAL_OS = Platform.OS;
  const day: TimingsMap = { Fajr: '03:00', Sunrise: '04:30', Dhuhr: '12:50', Asr: '17:00', Maghrib: '21:50', Isha: '00:20' };
  // Thursday morning; the days run Thursday, Friday, Saturday, Sunday.
  const NOW = new Date(2026, 5, 18, 10, 0, 0);
  const posted = () => (notifee.createTriggerNotification as jest.Mock).mock.calls;
  /** Prayer alerts as "weekday hh:mm → channel is an adhan's". */
  const at = (name: string) =>
    posted()
      .filter(([n]) => /^pt-\d+-/.test(n.id) && n.id.endsWith(`-${name}`))
      .map(([n, t]) => [new Date(t.timestamp).getDate(), String(n.android.channelId).includes('adhan')]);
  const sync = (alertModes: AlertModeMap, extra: Record<string, unknown> = {}) => {
    jest.clearAllMocks();
    return syncPrayerNotifications({
      enabled: true, prePrayerReminderMinutes: 0, notificationSound: 'adhan_makkah',
      today: day, tomorrow: day, week: [day, day, day, day], baseDate: NOW, alertModes, ...extra,
    });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
    (notifee.getNotificationSettings as jest.Mock).mockResolvedValue({ android: { alarm: 1 }, authorizationStatus: 1 });
    (notifee.getTriggerNotifications as jest.Mock).mockResolvedValue([]);
  });
  afterEach(() => jest.useRealTimers());
  afterAll(() => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => ORIGINAL_OS }));

  it('ʿAṣr silent on Fridays: no alert that day, the adhan on the days beside it', async () => {
    await sync({});
    expect(at('Asr').map(([d]) => d)).toEqual(expect.arrayContaining([18, 19, 20]));
    await sync({ 'Asr@5': 'silent' });
    expect(at('Asr').map(([d]) => d)).not.toContain(19);
    expect(at('Asr')).toEqual(expect.arrayContaining([[18, true], [20, true]]));
    expect(at('Dhuhr')).toEqual(expect.arrayContaining([[19, true]]));
  });

  it('a plain alert on one day', async () => {
    await sync({ 'Dhuhr@5': 'notification' });
    expect(at('Dhuhr')).toEqual(expect.arrayContaining([[18, true], [19, false], [20, true]]));
  });

  it('an ʿIshāʾ past midnight is the evening’s before: Friday’s rings on Saturday’s date', async () => {
    await sync({ 'Isha@5': 'silent' });
    const dates = at('Isha').map(([d]) => d);
    expect(dates).toContain(19); // Thursday's, at 00:20 on the 19th
    expect(dates).not.toContain(20); // Friday's
  });

  it('the reminder before it goes with it', async () => {
    await sync({ 'Asr@5': 'silent' }, { prePrayerReminderMinutes: 15 });
    const pre = posted().filter(([n]) => n.id.includes('pre-') && n.id.endsWith('Asr')).map(([, t]) => new Date(t.timestamp).getDate());
    expect(pre).toContain(18);
    expect(pre).not.toContain(19);
  });

  it('with none, the schedule is what it was', async () => {
    await sync({ Fajr: 'silent' });
    const before = JSON.stringify(posted());
    await sync({ Fajr: 'silent', 'Asr@2': 'silent' }); // a Tuesday, outside these days
    expect(JSON.stringify(posted())).toBe(before);
  });
});

describe('the page', () => {
  const open = () =>
    renderApp(<PrayerSoundsSettingsScreen />, {
      settings: { language: 'en' as never, notificationsEnabled: true, notificationSound: 'adhan_makkah' as never },
    });
  const press = (id: string) => fireEvent.press(screen.getByTestId(`prayer-sounds-day-${id}`));
  const selected = (label: string) => screen.getByLabelText(label).props.accessibilityState.selected;

  it('sets a day apart, says so under the prayer, and puts it back', async () => {
    await open();
    await press('5');
    await fireEvent.press(screen.getByLabelText('Asr: Silent'));
    expect(screen.getByLabelText('Friday, has its own choices')).toBeTruthy();
    expect(selected('Asr: Silent')).toBe(true);
    await press('every');
    expect(selected('Asr: Adhan')).toBe(true);
    expect(screen.getByText('Fri: Silent')).toBeTruthy();
    await press('5');
    await press('follow');
    expect(selected('Asr: Adhan')).toBe(true);
    expect(screen.queryByTestId('prayer-sounds-day-follow')).toBeNull();
  });

  it('several days at once: one tap for each prayer, not one for each day', async () => {
    await open();
    for (const d of ['1', '2', '3']) await press(d);
    await fireEvent.press(screen.getByLabelText('Dhuhr: Alert'));
    await press('every');
    expect(screen.getByText('Mon · Tue · Wed: Alert')).toBeTruthy();
    // Picked days that differ: none of the three, and which day has what.
    await press('3');
    await press('4');
    for (const m of ['Adhan', 'Alert', 'Silent']) expect(selected(`Dhuhr: ${m}`)).toBe(false);
    expect(screen.getByText('Wed: Alert')).toBeTruthy();
  });
});

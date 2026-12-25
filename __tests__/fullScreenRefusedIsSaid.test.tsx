/**
 * Full-screen alerts on in the app and off in the system: Today says so.
 *
 * Android's "Full-screen notifications" can be switched off for an app at
 * any time, and then a prayer's alert arrives as an ordinary notification
 * while the app's own switch still reads on. The one place that said so
 * was a row under that switch, in Settings → Notifications. A phone had it
 * off for three days and the first sign was a Dhuhr that did not fill the
 * screen (2026-11-25).
 */
import fs from 'fs';
import path from 'path';
import { Platform } from 'react-native';
import { fireEvent, renderApp, screen } from '../jest/render';
import { common, settings as words } from '../src/i18n/locales/en.json';

const mockOpen = jest.fn(async () => {});
jest.mock('../src/native/FullScreenAlarm', () => ({
  openFullScreenAlarmSettings: () => mockOpen(),
  canUseFullScreenAlarm: async () => false,
  fullScreenAlarmAvailable: true,
}));

import { PermissionBanners, permissionBannersShown } from '../src/screens/home/PermissionBanners';

const base = {
  usingLocalFallback: false,
  exactAlarmDenied: false,
  notifPermDenied: false,
  onRetryFetch: () => {},
};

describe('the notice on Today', () => {
  const os = Platform.OS;
  afterEach(() => {
    Platform.OS = os;
    mockOpen.mockClear();
  });

  it('counts as a notice — the page makes room for it', () => {
    expect(permissionBannersShown({ fullScreenBlocked: true })).toBe(true);
    expect(permissionBannersShown({ fullScreenBlocked: false })).toBe(false);
  });

  it('nothing is drawn when the system allows it', async () => {
    const { isBlank } = await renderApp(<PermissionBanners {...base} fullScreenBlocked={false} />);
    expect(isBlank()).toBe(true);
  });

  it('Android: says what is off and what happens instead, and opens the system’s switch', async () => {
    Platform.OS = 'android';
    await renderApp(<PermissionBanners {...base} fullScreenBlocked />);
    expect(screen.getByText(`${words.prayerAlertFullScreenBlocked}. ${words.prayerAlertFullScreenBlockedHelp}`)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: common.openSettings }));
    expect(mockOpen).toHaveBeenCalledTimes(1);
  });

  it('iPhone: the words for alarms there', async () => {
    Platform.OS = 'ios';
    await renderApp(<PermissionBanners {...base} fullScreenBlocked />);
    expect(screen.getByText(words.prayerAlertFullScreenBlockedHelpIos, { exact: false })).toBeTruthy();
    expect(screen.queryByText(words.prayerAlertFullScreenBlockedHelp, { exact: false })).toBeNull();
  });

  it('uses the sentences every language already has', () => {
    const dir = path.join(__dirname, '..', 'src', 'i18n', 'locales');
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) {
      const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).settings;
      for (const key of ['prayerAlertFullScreenBlocked', 'prayerAlertFullScreenBlockedHelp', 'prayerAlertFullScreenBlockedHelpIos']) {
        expect(`${f} ${key}: ${typeof s[key] === 'string' && s[key].length > 0}`).toBe(`${f} ${key}: true`);
      }
    }
  });
});

describe('Today asks', () => {
  const home = fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', 'HomeScreen.tsx'), 'utf8');

  it('only while alerts and the full-screen switch are both on', () => {
    expect(home).toMatch(
      /useFullScreenAlarmSwitch\(\s*settings\.notificationsEnabled && settings\.prayerAlertFullScreen,\s*noFullScreenChange,\s*\)/,
    );
    expect(home).toMatch(/const fullScreenBlocked = settings\.notificationsEnabled && settings\.prayerAlertFullScreen && fullScreenRefused;/);
  });

  it('and hands the answer to both places the notices are drawn, and to the room made for them', () => {
    expect(home.match(/fullScreenBlocked=\{fullScreenBlocked\}/g)).toHaveLength(2);
    expect(home).toMatch(/notifPermDenied \|\|\s*fullScreenBlocked \|\|/);
    expect(home).toMatch(/notifPermDenied,\s*fullScreenBlocked,\s*timezoneShift,/);
  });
});

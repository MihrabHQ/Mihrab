/**
 * An alert that cannot arrive is said, on Android as on the iPhone.
 *
 * With notifications switched off for Mihrab in Android's settings, Prayer
 * alerts read on, Today said nothing, and no prayer's alert came (the
 * four-phone check, 28 December 2026). The iPhone was asked; Android was asked
 * only about exact alarms.
 */
import { AppState, Linking, PermissionsAndroid, Platform } from 'react-native';
import { act, fireEvent, renderApp, screen, waitFor } from '../jest/render';
import { home, settings as words } from '../src/i18n/locales/en.json';
import notifee, { AndroidNotificationSetting, AuthorizationStatus } from '../src/native/Alerts';
import { alertAccessOf, useAlertAccess } from '../src/notifications/alertAccess';
import { locationRefused } from '../src/location/locationRefused';
import { PermissionBanners } from '../src/screens/home/PermissionBanners';

const { ENABLED, DISABLED } = AndroidNotificationSetting;
const { AUTHORIZED, PROVISIONAL, DENIED, NOT_DETERMINED } = AuthorizationStatus;
const said = (authorizationStatus: number, alarm: number = ENABLED) => ({ authorizationStatus, android: { alarm } });

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
  jest.restoreAllMocks();
});

describe('one answer for both systems', () => {
  it.each([
    ['android', AUTHORIZED, ENABLED, 'ok'],
    ['android', AUTHORIZED, DISABLED, 'inexact'],
    ['android', DENIED, ENABLED, 'off'],
    // Refused outright: that is the thing to say, whatever the alarms are.
    ['android', DENIED, DISABLED, 'off'],
    ['ios', AUTHORIZED, DISABLED, 'ok'],
    ['ios', PROVISIONAL, ENABLED, 'ok'],
    ['ios', DENIED, ENABLED, 'off'],
    ['ios', NOT_DETERMINED, ENABLED, 'off'],
    ['web', DENIED, DISABLED, 'ok'],
  ])('%s, status %i, alarms %i: %s', (system, status, alarm, answer) => {
    expect(alertAccessOf(system, said(status, alarm))).toBe(answer);
  });
});

describe('kept up while it matters', () => {
  function Shown({ wanted }: { wanted: boolean }) {
    return (
      <PermissionBanners
        usingLocalFallback={false}
        exactAlarmDenied={false}
        notifPermDenied={useAlertAccess(wanted) === 'off'}
        onRetryFetch={() => {}}
      />
    );
  }

  it('Android: Today says so, opens the settings, and it goes when they are allowed again', async () => {
    Platform.OS = 'android';
    let back: (s: string) => void = () => {};
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, f) => {
      back = f as typeof back;
      return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
    });
    const ask = jest.spyOn(notifee, 'getNotificationSettings').mockResolvedValue(said(DENIED) as never);
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await renderApp(<Shown wanted />);
    expect(await screen.findByText(home.notifPermDenied)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /settings/i }));
    expect(open).toHaveBeenCalledTimes(1);
    ask.mockResolvedValue(said(AUTHORIZED) as never);
    await act(async () => back('active'));
    await waitFor(() => expect(screen.queryByText(home.notifPermDenied)).toBeNull());
  });

  it('nothing is asked or said with every alert off', async () => {
    Platform.OS = 'android';
    const ask = jest.spyOn(notifee, 'getNotificationSettings').mockResolvedValue(said(DENIED) as never);
    ask.mockClear();
    await renderApp(<Shown wanted={false} />);
    expect(ask).not.toHaveBeenCalled();
    expect(screen.queryByText(home.notifPermDenied)).toBeNull();
  });
});

describe('location refused', () => {
  const { ACCESS_COARSE_LOCATION } = PermissionsAndroid.PERMISSIONS;

  it('Android: an approximate grant is enough', async () => {
    Platform.OS = 'android';
    const check = jest.spyOn(PermissionsAndroid, 'check');
    check.mockImplementation(async p => p === ACCESS_COARSE_LOCATION);
    expect(await locationRefused()).toBe(false);
    check.mockResolvedValue(false);
    expect(await locationRefused()).toBe(true);
  });

  it('is said in words that name the way out', () => {
    expect(words.locationRefusedHelp).toMatch(/settings/);
    expect(words.alertsRefusedHelp).toMatch(/settings/);
  });
});

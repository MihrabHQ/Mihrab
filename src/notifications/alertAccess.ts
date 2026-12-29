/**
 * CAN A PRAYER'S ALERT ARRIVE? One answer, for Android and the iPhone alike.
 *
 * Today asked each system its own question: the iPhone whether notifications
 * are allowed, Android only whether an exact alarm is. So on Android, with
 * notifications refused, or switched off for Mihrab in the phone's settings,
 * the switch here read on, nothing was said, and no alert came (found in the
 * four-phone check, 28 December 2026).
 *
 *   • `off`     — the system shows none of Mihrab's notifications.
 *   • `inexact` — Android will show them, and may bring them late.
 *   • `ok`      — nothing in the way.
 */
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import notifee, { AndroidNotificationSetting, AuthorizationStatus } from '../native/Alerts';

export type AlertAccess = 'ok' | 'inexact' | 'off';

/** Pure, for the tests. */
export function alertAccessOf(
  os: string,
  s: { authorizationStatus: number; android: { alarm: number } },
): AlertAccess {
  // Mihrab Web and the desktop app: the browser and the computer ask in their
  // own way, where the reader switches the alerts on.
  if (os !== 'android' && os !== 'ios') return 'ok';
  const allowed =
    s.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
    s.authorizationStatus === AuthorizationStatus.PROVISIONAL;
  if (!allowed) return 'off';
  return os === 'android' && s.android.alarm !== AndroidNotificationSetting.ENABLED ? 'inexact' : 'ok';
}

/**
 * The same, kept up while `wanted`: looked at now, and on every return to the
 * app, which is how somebody comes back from the system's switch.
 */
export function useAlertAccess(wanted: boolean): AlertAccess {
  const [access, setAccess] = useState<AlertAccess>('ok');
  useEffect(() => {
    if (!wanted) {
      setAccess('ok');
      return;
    }
    let alive = true;
    const look = () => {
      notifee
        .getNotificationSettings()
        .then(s => {
          if (alive) setAccess(alertAccessOf(Platform.OS, s));
        })
        .catch(e => console.warn('getNotificationSettings:', e));
    };
    look();
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') look();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [wanted]);
  return access;
}

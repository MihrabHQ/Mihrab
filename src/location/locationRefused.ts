/**
 * MAY THE APP ASK THE PHONE WHERE IT IS?
 *
 * With location refused, "Automatic" cannot move the times, and nothing said
 * so: Today read "Not updated", and Settings › Location showed Automatic as if
 * all were well (the four-phone check, 28 December 2026). An "approximate"
 * grant on Android is a yes; a town needs no more.
 */
import { useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { backgroundLocationStatus } from '../native/BackgroundLocation';

export async function locationRefused(): Promise<boolean> {
  try {
    if (Platform.OS === 'android') {
      const { ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION } = PermissionsAndroid.PERMISSIONS;
      return !(
        (await PermissionsAndroid.check(ACCESS_FINE_LOCATION)) ||
        (await PermissionsAndroid.check(ACCESS_COARSE_LOCATION))
      );
    }
    if (Platform.OS === 'ios') return (await backgroundLocationStatus()).refused === true;
    return false;
  } catch {
    return false;
  }
}

/** The same, while `asked`: now, and on every return to the app. */
export function useLocationRefused(asked: boolean): boolean {
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    if (!asked) {
      setRefused(false);
      return;
    }
    let alive = true;
    const look = () => {
      void locationRefused().then(no => {
        if (alive) setRefused(no);
      });
    };
    look();
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') look();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [asked]);
  return refused;
}

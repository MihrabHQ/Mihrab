/**
 * "Mihrab closed unexpectedly. Email the report?" — asked once, a few
 * seconds into the launch after a crash.
 *
 * A system alert and not a sheet of ours: it is drawn by the phone, needs
 * nothing of the app to be working, and reads as what it is — an
 * interruption, once, with two plain answers. Either answer ends it: the
 * report stays in Settings › About for a fortnight for whoever answers
 * "not now" and thinks better of it (crashReport.ts).
 *
 * Renders nothing.
 */
import { useEffect } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { isLaunchCrash, loadPendingCrash, markCrashOffered, sendCrashReport, type PendingCrash } from './crashReport';

/** After the launch has settled: this is not what the person opened the app for. */
const OFFER_AFTER_MS = 3_000;

type T = (key: string, fallback: string) => string;

/** The alert itself — also what the About row raises, with a third answer. */
export function offerCrashReport(crash: PendingCrash, t: T, language: string, onDelete?: () => void): void {
  const send = () => void sendCrashReport(crash, language, t('crash.prompt', 'What were you doing when the app closed? (optional)'));
  Alert.alert(
    isLaunchCrash(crash) ? t('crash.launchTitle', 'Mihrab closed while opening') : t('crash.offerTitle', 'Mihrab closed unexpectedly'),
    t(
      'crash.offerBody',
      'A report of what went wrong was saved on this device. It holds the error, the app version, your device model and system version, and a few app settings — never your location. Nothing is sent unless you send it: it opens in your mail app, where you can read it first.',
    ),
    [
      ...(onDelete ? [{ text: t('crash.delete', 'Delete the report'), style: 'destructive' as const, onPress: onDelete }] : []),
      { text: t('crash.notNow', 'Not now'), style: 'cancel' as const },
      { text: t('crash.send', 'Email the report'), onPress: send },
    ],
  );
}

export function CrashReportOffer() {
  const { t, i18n } = useTranslation();
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      void loadPendingCrash()
        .then(crash => {
          if (!live || !crash || crash.offered) return;
          // Before the alert, not after an answer: an alert the app dies
          // under must not come back at every launch.
          void markCrashOffered(crash);
          offerCrashReport(crash, t as unknown as T, i18n.language);
        })
        .catch(() => undefined);
    }, OFFER_AFTER_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // Once per launch: the language of the alert is the language at launch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

import type { PrayerDayState } from '../../hooks/prayerDayState';
import type { PrayerAppSettings } from '../../settings/types';
import { useState, useRef, useCallback } from 'react';
import { isDesktop } from '../../responsive/breakpoints';
import { getEffectiveDataProvider } from '../../settings/effectiveProvider';
import { useKeepLatest } from '../../hooks/useLatest';
import { refreshStoredPrayerData } from '../../prayer/refreshStoredData';

/** The pull that loads the day again, and when the note on a changed time zone was put away. */
export function useHomeRefresh({
  state,
  settings,
  retry,
}: {
  state: PrayerDayState;
  settings: PrayerAppSettings;
  retry: (isBackgroundRefresh?: boolean) => void;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  /**
   * Whether anything is drawn above the hero — the three banner
   * conditions `PermissionBanners` knows (a provider that fell back,
   * exact alarms revoked, notifications denied).
   *
   * It decides who is under the status bar: the sky, or a notice. Both
   * cannot be, and the notice wins because it is on top.
   */
  /**
   * The clocks changed where this reader is, and the times below moved
   * with them (issue #56). Dismissal is keyed by WHEN it was noticed, so
   * reading one notice does not silence the next change — a reader who
   * dismisses Morocco's September shift still hears about the next one.
   */
  const [tzNoticeDismissedAt, setTzNoticeDismissedAt] = useState<number | null>(
    null,
  );

  /**
   * PULL THE PAGE DOWN TO REFRESH THE TIMES.
   *
   * The same action as the month table's button and the row in Settings
   * (`refreshStoredPrayerData`): re-download the published table, drop
   * this month's stored rows and fetch them again. Not a re-render — a
   * repair, for the case where what is stored is wrong rather than
   * missing, which is what issue #56 turned out to be.
   *
   * Then `retry()`, because the cache being right is not the same as the
   * screen showing it: the page is holding times it read before the
   * refresh, and nothing else would go back for them.
   *
   * Never on Catalyst — a pull is a thumb (`PullToRefresh`).
   */
  const pullEnabled = !isDesktop && state.phase === 'ready';
  const refreshParams =
    state.phase === 'ready'
      ? {
          provider: getEffectiveDataProvider(
            settings.dataProviderAuto,
            settings.dataProvider,
            { latitude: state.latitude, longitude: state.longitude },
            settings.calculationMethod,
          ),
          latitude: state.latitude,
          longitude: state.longitude,
          calculationMethod: settings.calculationMethod,
          school: settings.school,
        }
      : null;
  const refreshParamsRef = useRef(refreshParams);
  useKeepLatest(refreshParamsRef, refreshParams);
  const onPullRefresh = useCallback(
    async (report: (current: number, total: number) => void) => {
      const params = refreshParamsRef.current;
      if (!params) return;
      await refreshStoredPrayerData(params, { onProgress: report });
      retry(true);
    },
    [retry],
  );
  return { tzNoticeDismissedAt, setTzNoticeDismissedAt, pullEnabled, refreshParams, onPullRefresh };
}

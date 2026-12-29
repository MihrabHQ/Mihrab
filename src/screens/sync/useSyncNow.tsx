/**
 * "Sync now", from the screen showing the data that would travel.
 *
 * `ready` only once sync would do something — a folder AND a paired device.
 * Before that the Qur'an tab asks once whether to set it up (`SyncHint`).
 *
 * The rounds that matter are the ones someone asks for: they read on their
 * phone and want the place on the tablet before they put the phone down, and
 * the automatic round on app open cannot help with that. It reports the same
 * outcomes as the Sync screen, in the same words (`roundReport.ts`), because
 * a round that found nothing must not be called "Synced" here and something
 * else there.
 */
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { listPeers } from '../../sync/peers';
import { reportForRound } from '../../sync/roundReport';
import { runSyncNow, syncIsReady } from '../../sync/runSync';
import { useSyncDialog } from './useSyncDialog';
import { useDateTimeLabel } from '../../hooks/useDateTimeLabel';

export function useSyncNow() {
  const { t } = useTranslation();
  const when = useDateTimeLabel();
  // The app's own sheet, not the platform's. See useSyncDialog.
  const { tell, dialog } = useSyncDialog();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  // On focus: set up in Settings and come back, and it is here; remove the
  // last device, and it is not.
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void (async () => {
        const can = await syncIsReady();
        if (alive) setReady(can);
      })();
      return () => {
        alive = false;
      };
    }, []),
  );
  const run = useCallback(() => {
    if (busy) return;
    void (async () => {
      setBusy(true);
      try {
        const result = await runSyncNow();
        const report = reportForRound(result, await listPeers(), {
          unnamedDevice: t('sync.unnamedDevice'),
          formatWhen: when,
        });
        tell(t(report.title), t(report.body, { defaultValue: report.body, ...report.vars }));
      } finally {
        setBusy(false);
      }
    })();
  }, [busy, t, tell, when]);
  return { ready, busy, run, dialog };
}

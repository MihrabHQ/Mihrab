/**
 * What is downloading, what is waiting, and what stopped — the top of
 * Settings → Downloads.
 *
 * The page had one row for the running job: a name, a count and Cancel.
 * It is where a press on the strip and on the notification now lands, so
 * it has to answer what those two cannot: how far in the job's own unit
 * AND as a percentage, how long is left, what is queued behind it (each
 * with a way out of the queue), and — when nothing is running — the
 * download that stopped part way, with Continue beside it.
 *
 * It reads the manager and nothing else. The inventory below it ("On this
 * device") is the page's; this is only the work in flight.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsGroup } from '../screens/settings/SettingsGroup';
import { useAppPalette } from '../hooks/useAppPalette';
import { DownloadRow, TextAction } from './downloadsUi';
import { ETA_WARMUP_MS, etaMs, etaParts, pushEtaSample, type EtaSample } from './downloadEta';
import {
  cancelQuranDownload,
  countless,
  dequeueQuranDownload,
  dismissResumableJob,
  jobDisplayName,
  jobProgressText,
  queuedQuranDownloads,
  resumableJob,
  resumeQuranDownload,
  type QuranDownloadJob,
  type QuranDownloadState,
} from './quranDownloadManager';

/** A key for a row: the kind and whatever tells two of a kind apart. */
function jobKey(job: QuranDownloadJob): string {
  return JSON.stringify(
    job.kind === 'surah' ? { kind: job.kind, reciterId: job.reciterId, surah: job.surah } : job,
  );
}

/** Is there anything for the section to show? */
export function hasOngoingDownloads(download: QuranDownloadState): boolean {
  return download.running != null || queuedQuranDownloads().length > 0 || resumableJob() != null;
}

export function OngoingDownloads({ download }: { download: QuranDownloadState }) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — queuedQuranDownloads(), resumableJob() (the
  // manager's own state), jobDisplayName() and jobProgressText() (i18n.t).
  'use no memo';
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const running = download.running;
  const { done, total } = download.progress;

  /**
   * The rate, from what this page has watched (downloadEta.ts). A tick
   * keeps the samples coming while a large file is in flight and the
   * count is not moving, so "about 2 min left" does not freeze on screen.
   */
  const samples = useRef<{ key: string | null; since: number; list: EtaSample[] }>({
    key: null,
    since: 0,
    list: [],
  });
  const [leftMs, setLeftMs] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const key = running ? jobKey(running) : null;
  useEffect(() => {
    if (!key) return undefined;
    const timer = setInterval(() => setTick(n => n + 1), 2000);
    return () => clearInterval(timer);
  }, [key]);
  useEffect(() => {
    const now = Date.now();
    if (samples.current.key !== key) samples.current = { key, since: now, list: [] };
    if (!key) {
      setLeftMs(null);
      return;
    }
    // Not the opening burst — see ETA_WARMUP_MS.
    if (now - samples.current.since < ETA_WARMUP_MS) return;
    samples.current.list = pushEtaSample(samples.current.list, { at: now, done });
    setLeftMs(etaMs(samples.current.list, total));
  }, [key, done, total, tick]);

  const queued = queuedQuranDownloads();
  const stopped = running ? null : resumableJob();
  if (!running && queued.length === 0 && !stopped) return null;

  const rows = [];

  if (running) {
    const counted = total > 0 && !countless(running);
    const pct = counted ? Math.floor((done / total) * 100) : 0;
    const left = counted ? etaParts(leftMs) : null;
    const leftText =
      left == null
        ? undefined
        : left.unit === 'underMinute'
          ? t('downloads.timeLeftUnderMinute', 'Less than a minute left')
          : left.unit === 'minutes'
            ? t('downloads.timeLeftMinutes', {
                defaultValue: 'About {{minutes}} min left',
                minutes: left.value,
              })
            : t('downloads.timeLeftHours', {
                defaultValue: 'About {{hours}} h left',
                hours: left.value,
              });
    rows.push(
      <DownloadRow
        key={`running-${key}`}
        testID="downloads-ongoing-running"
        title={jobDisplayName(running)}
        sub={
          counted
            ? `${t('downloads.percent', { defaultValue: '{{pct}}%', pct })} · ${jobProgressText(running, done, total)}`
            : jobProgressText(running, done, total)
        }
        detail={leftText}
        progress={counted ? done / total : undefined}
        actions={
          <TextAction
            label={t('common.cancel', 'Cancel')}
            accessibilityLabel={`${t('common.cancel', 'Cancel')} — ${jobDisplayName(running)}`}
            color={palette.danger}
            onPress={() => cancelQuranDownload()}
          />
        }
      />,
    );
  }

  for (const job of queued) {
    const name = jobDisplayName(job);
    rows.push(
      <DownloadRow
        key={`queued-${jobKey(job)}`}
        testID="downloads-ongoing-queued"
        title={name}
        sub={t('tajweed.waiting', 'After the download that is running')}
        actions={
          <TextAction
            label={t('common.cancel', 'Cancel')}
            accessibilityLabel={`${t('common.cancel', 'Cancel')} — ${name}`}
            color={palette.danger}
            onPress={() => dequeueQuranDownload(job)}
          />
        }
      />,
    );
  }

  if (stopped) {
    // How far it got is known only for a run that stopped in this
    // session; a note read back from disk says which job and no more.
    const last = download.last?.interrupted ? download.last : null;
    const pct = last && last.total > 0 ? Math.floor((last.done / last.total) * 100) : null;
    const name = jobDisplayName(stopped);
    rows.push(
      <DownloadRow
        key={`stopped-${jobKey(stopped)}`}
        testID="downloads-ongoing-stopped"
        title={name}
        sub={
          pct != null
            ? t('downloads.stoppedAt', { defaultValue: 'Stopped at {{pct}}% · kept', pct })
            : t('quran.downloadStoppedTitle')
        }
        detail={last ? jobProgressText(stopped, last.done, last.total) : undefined}
        progress={last && last.total > 0 ? last.done / last.total : undefined}
        actions={
          <>
            <TextAction
              label={t('quran.listenDownloadResume', 'Continue downloading')}
              color={palette.accentSolid}
              onPress={() => resumeQuranDownload()}
            />
            <TextAction
              label={t('common.dismiss', 'Dismiss')}
              accessibilityLabel={`${t('common.dismiss', 'Dismiss')} — ${name}`}
              color={palette.muted}
              onPress={() => dismissResumableJob()}
            />
          </>
        }
      />,
    );
  }

  return (
    <SettingsGroup title={t('downloads.groupDownloading', 'Downloading')}>{rows}</SettingsGroup>
  );
}

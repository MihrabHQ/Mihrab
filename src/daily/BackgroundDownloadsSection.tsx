/**
 * Settings → Downloads: "Card backgrounds" (docs/daily-cards-plan.md
 * §12.7 step 3). Standard ships in the app; the two rows here download
 * Extended (eight a category with Standard's) and Full (every photo),
 * from the data-backgrounds-v1 release, sizes from the manifest.
 *
 * One run at a time for the section; the run belongs to the module, so
 * leaving the screen does not stop it and coming back shows it.
 */
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsGroup } from '../screens/settings/SettingsGroup';
import { DownloadRow, TextAction } from '../quran/downloadsUi';
import { useAppPalette } from '../hooks/useAppPalette';
import { backgroundStore } from './backgroundStoreDevice';
import { tierFiles, type ManifestItem, type RunResult, type Tier } from './backgroundStore';
import manifest from '../../assets/backgrounds/manifest.json';

export const BACKGROUND_ITEMS = (manifest as { items: ManifestItem[] }).items;

type Run = { tier: Tier; done: number; of: number } | null;
let run: Run = null;
let lastResult: RunResult | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach(l => l());

export function startBackgroundTier(tier: Tier): void {
  if (run) return;
  run = { tier, done: 0, of: tierFiles(BACKGROUND_ITEMS, tier).length };
  tell();
  void backgroundStore
    .download(BACKGROUND_ITEMS, tier, (done, of) => {
      run = { tier, done, of };
      tell();
    })
    .then(r => (lastResult = r))
    .catch(() => (lastResult = { done: 0, failed: [], stopped: 'connection' }))
    .finally(() => {
      run = null;
      tell();
    });
}

export function useBackgroundRun(): Run {
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump(n => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return run;
}

export function BackgroundDownloadsSection({ onChanged }: { onChanged?: () => void }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const current = useBackgroundRun();
  const [have, setHave] = useState<Record<'extended' | 'full', { present: number; files: number; bytes: number }>>({
    extended: { present: 0, files: 0, bytes: 0 },
    full: { present: 0, files: 0, bytes: 0 },
  });

  const refresh = useCallback(async () => {
    const out = { ...have };
    for (const tier of ['extended', 'full'] as const) {
      // What the row's Download fetches: Full includes Extended.
      const own = tierFiles(BACKGROUND_ITEMS, tier);
      let present = 0;
      let bytes = 0;
      const paths = await backgroundStore.localPaths(own);
      own.forEach((f, i) => {
        if (paths[i]) {
          present++;
          bytes += f.bytes;
        }
      });
      out[tier] = { present, files: own.length, bytes };
    }
    setHave(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const running = current != null;
  useEffect(() => {
    if (!running) {
      void refresh().then(() => onChanged?.());
    }
  }, [running, refresh, onChanged]);

  const rows = (['extended', 'full'] as const).map(tier => {
    const h = have[tier];
    const own = tierFiles(BACKGROUND_ITEMS, tier);
    const total = own.reduce((s, f) => s + f.bytes, 0);
    const photos = own.length / 2;
    const live = current?.tier === tier ? current : null;
    const whole = h.present >= h.files && h.files > 0;
    const title =
      tier === 'extended'
        ? t('downloads.backgroundsExtended', 'More card backgrounds')
        : t('downloads.backgroundsFull', 'All card backgrounds');
    const sub = live
      ? t('downloads.backgroundsProgress', { defaultValue: '{{done}} of {{total}} files', done: live.done, total: live.of })
      : t('downloads.backgroundsPhotos', { defaultValue: '{{count}} photos', count: photos });
    return (
      <DownloadRow
        key={tier}
        title={title}
        sub={sub}
        bytes={total}
        progress={live ? live.done / Math.max(1, live.of) : h.present > 0 && !whole ? h.present / h.files : undefined}
        actions={
          <>
            {live ? (
              <TextAction label={t('common.stop', 'Stop')} color={palette.danger} onPress={() => backgroundStore.cancel()} />
            ) : whole ? null : (
              <TextAction
                label={
                  h.present > 0
                    ? t('quran.listenDownloadResume', 'Continue downloading')
                    : t('quran.listenDownloadStart', 'Download')
                }
                color={palette.accentSolid}
                disabled={running}
                onPress={() => startBackgroundTier(tier)}
              />
            )}
            {(tier === 'full' ? h.present > have.extended.present : h.present > 0) && !live ? (
              <TextAction
                label={t('common.delete', 'Delete')}
                accessibilityLabel={`${t('common.delete', 'Delete')} — ${title}`}
                color={palette.danger}
                disabled={running}
                onPress={() => void backgroundStore.remove(BACKGROUND_ITEMS, tier).then(refresh).then(() => onChanged?.())}
              />
            ) : null}
          </>
        }
      />
    );
  });

  return (
    <SettingsGroup
      title={t('downloads.backgroundsTitle', 'Card backgrounds')}
      footer={
        lastResult && lastResult.stopped === 'connection'
          ? t('downloads.backgroundsStopped', 'The download stopped: the connection was lost. Continue when you are back online.')
          : t(
              'downloads.backgroundsFooter',
              'Photos for the cards you make. A few come with the app; these are downloaded from Mihrab’s own GitHub.',
            )
      }>
      {rows}
    </SettingsGroup>
  );
}

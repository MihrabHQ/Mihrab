/**
 * The āyah sheet's Words tab (docs/quran-word-study-plan.md §5.6). It is
 * there whether or not the set is downloaded: the one place a reader who
 * has never heard of the feature can find it.
 *
 *   Not downloaded: what it is, how big, and a button. Nothing is asked of
 *   the network before the button.
 *   Downloading: the progress, in place.
 *   Downloaded: for now, how to use it — tap a word of the āyah above. The
 *   list of the āyah's words and its grammar come in a later task.
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import {
  quranDownloadState,
  startQuranDownload,
  subscribeQuranDownload,
} from '../quranDownloadManager';
import type { WordStudyView } from './useWordStudy';

export function WordsPanel({ view }: { view: WordStudyView }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const [dl, setDl] = useState(quranDownloadState);
  useEffect(() => subscribeQuranDownload(setDl), []);
  const running = dl.running?.kind === 'wordStudy';
  const pct = running && dl.progress.total > 0 ? Math.round((dl.progress.done / dl.progress.total) * 100) : 0;
  const lastFailed =
    !running && dl.last?.job.kind === 'wordStudy' && !dl.last.complete && !dl.last.cancelled ? dl.last : null;

  if (view.state === 'ready') {
    return (
      <Text style={[styles.body, { color: palette.muted }]}>
        {t('wordStudy.tapAWord', 'Tap a word of the āyah above to see its meaning, root and grammar.')}
      </Text>
    );
  }
  if (view.state === 'loading' && !running) return null;

  return (
    <View style={styles.offer}>
      <Text style={[styles.body, { color: palette.text }]}>
        {t('wordStudy.offerBody', 'The meaning, root and grammar of every word, from the Quranic Arabic Corpus. About 5 MB.')}
      </Text>
      {running ? (
        <Text style={[styles.body, { color: palette.muted }]}>
          {t('quran.tafsirDownloadStrip', {
            defaultValue: 'Downloading {{name}} · {{pct}}%',
            name: t('downloads.wordStudy', 'Word meanings and grammar'),
            pct,
          })}
        </Text>
      ) : (
        <>
          {lastFailed?.error ? (
            <Text style={[styles.body, { color: palette.danger }]}>
              {t(lastFailed.error.key, { defaultValue: lastFailed.error.fallback, ...lastFailed.error.params })}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={dl.running != null}
            onPress={() => startQuranDownload({ kind: 'wordStudy' })}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: palette.accentSolid },
              (pressed || dl.running != null) && styles.dim,
            ]}>
            <Text style={[styles.buttonLabel, { color: palette.onAccent }]}>
              {lastFailed ? t('common.tryAgain', 'Try again') : t('downloads.riwayahDownload', 'Download')}
            </Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  offer: { gap: SPACING.sm },
  body: { fontSize: TYPE.footnote.fontSize, lineHeight: 19 },
  button: {
    alignSelf: 'flex-start',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.full,
  },
  buttonLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  dim: { opacity: 0.6 },
});

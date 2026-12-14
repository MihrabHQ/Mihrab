/**
 * The line across the top of the Quran while something is downloading.
 *
 * ── WHY IT IS ITS OWN FILE ────────────────────────────────────────────
 *
 * It was written inside `MushafReader`, for the mushaf's fonts, and so it
 * only ever appeared there and only ever said "Downloading the mushaf".
 * The recitation downloads — a whole reciter from the picker, one surah
 * from the ayah sheet — had no strip at all: the surah one had a line of
 * text inside a sheet that stops existing the moment you close it, and the
 * reciter one had a row in a list you have to go back to.
 *
 * The manager already owns all three (see `quranDownloadManager`), and a
 * download that survives its screen needs somewhere to be seen from the
 * screens it survived into. So the strip moved out here, learned to name
 * whichever job is running, and is drawn by every Quran screen.
 *
 * ── ONE STRIP, BECAUSE THERE IS ONE DOWNLOAD ──────────────────────────
 *
 * The manager runs one job at a time by design, so this never has to
 * stack or choose. It renders the running job or nothing, which is also
 * why it is safe to mount on several screens at once: only the screen you
 * are looking at is drawing.
 *
 * ── AND IT IS A DOOR ──────────────────────────────────────────────────
 *
 * Pressing the line (its words or its bar — not Hide or Cancel) opens
 * Downloads, where the run is listed with what it has fetched, what is
 * waiting behind it, and how long is left. A progress line that goes
 * nowhere when pressed reads as broken; this one says "42%" and the page
 * behind it says the rest.
 */
import { useContext, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../hooks/useAppPalette';
import { findReciter } from './audio/reciters';
import { findTafsirEdition, tafsirNameInSentence } from './tafsir';
import { findTranslationEdition } from './translations';
import {
  cancelQuranDownload,
  dismissResumableJob,
  hideQuranDownloadStrip,
  fontSetOf,
  jobDisplayName,
  jobSurahName,
  riwayahLabel,
  quranDownloadState,
  resumeQuranDownload,
  subscribeQuranDownload,
  type QuranDownloadJob,
  type QuranDownloadState,
} from './quranDownloadManager';
import { SPACING } from '../theme/tokens';
import { TYPE } from '../theme/typography';

/**
 * Follow the manager.
 *
 * Exported because a screen sometimes has to know a strip is up before it
 * draws anything else — the reader pads itself past iOS's floating header
 * and must not do it twice.
 */
export function useQuranDownloadRun(): QuranDownloadState {
  const [run, setRun] = useState<QuranDownloadState>(quranDownloadState);
  useEffect(() => subscribeQuranDownload(setRun), []);
  return run;
}

/**
 * Open Downloads. The context rather than `useNavigation`, which throws
 * outside a navigator — the strip is also drawn bare, in tests and in the
 * web shell's preview — and there a press simply does nothing.
 */
function useOpenDownloads(): () => void {
  const navigation = useContext(NavigationContext);
  return () => {
    (navigation as { navigate?: (name: string) => void } | undefined)?.navigate?.(
      'SettingsDownloads',
    );
  };
}

type Props = {
  /**
   * What the strip has to clear above itself, dp. Zero under an opaque
   * header that is already in flow; the header's height under iOS's
   * translucent one; the cutout in fullscreen.
   */
  top?: number;
};

export function QuranDownloadStrip({ top = 0 }: Props) {
  const run = useQuranDownloadRun();
  return <QuranDownloadStripView run={run} top={top} />;
}

/** The strip itself, given the state — the shape a test can render. */
export function QuranDownloadStripView({
  run,
  top = 0,
}: Props & { run: QuranDownloadState }) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — riwayahLabel() (i18n.t  [src/i18n/index.ts); findReciter() (decoded); jobSurahName() (i18n.language  [src/i18n/index.ts)
  // (tools/compiler-impure.js; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const openDownloads = useOpenDownloads();
  const job = run.running;
  /**
   * A DOWNLOAD THAT STOPPED IS STILL SOMETHING THE READER HAS — #55.
   *
   * The strip used to render the running job or nothing, so the moment a
   * connection went the only thing on screen about the download
   * disappeared: no bar, no number, nothing to press. Told "it failed" by
   * a notification and shown nothing by the app, the reporter's
   * conclusion — that the 85% was gone and the only way forward was to
   * delete and start again — was the reasonable one.
   *
   * So the strip stays, saying where it stopped, with the two answers
   * that exist: pick it up, or let it go. The bytes are on disk either
   * way; "let it go" only takes the offer away.
   */
  if (!job) {
    const stopped = run.last;
    if (!stopped || !stopped.interrupted) return null;
    return (
      <StoppedStrip
        job={stopped.job}
        done={stopped.done}
        total={stopped.total}
        top={top}
      />
    );
  }

  if (run.hidden) return null;

  const { done, total } = run.progress;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  // Each job names itself. A bar that says "the mushaf" while it fetches
  // a surah of Abdul Basit is the kind of small lie that survives for
  // releases because nobody reads a progress strip twice.
  const label =
    job.kind === 'fonts'
      ? fontSetOf(job) === 'v2'
        ? t('quran.mushafDownloadStrip', {
            defaultValue: 'Downloading the mushaf · {{pct}}%',
            pct,
          })
        : t('tajweed.downloadStrip', {
            defaultValue: 'Downloading the tajweed colours · {{pct}}%',
            pct,
          })
      : job.kind === 'tafsir'
        ? t('quran.tafsirDownloadStrip', {
            defaultValue: 'Downloading {{name}} · {{pct}}%',
            name: tafsirNameInSentence(
              findTafsirEdition(job.editionId)?.label ?? job.editionId,
            ),
            pct,
          })
      : job.kind === 'translation'
        ? t('quran.tafsirDownloadStrip', {
            defaultValue: 'Downloading {{name}} · {{pct}}%',
            name: tafsirNameInSentence(
              findTranslationEdition(job.editionId)?.label ?? job.editionId,
            ),
            pct,
          })
      : job.kind === 'wordMeanings'
        ? t('quran.wordMeaningsStrip', {
            defaultValue: 'Downloading word meanings · {{pct}}%',
            pct,
          })
      : job.kind === 'wordStudy'
        ? t('quran.tafsirDownloadStrip', {
            defaultValue: 'Downloading {{name}} · {{pct}}%',
            name: t('downloads.wordStudy', 'Word meanings and grammar'),
            pct,
          })
      : job.kind === 'riwayah'
        ? t('quran.riwayahDownloading', {
            defaultValue: 'Downloading {{name}}',
            name: riwayahLabel(job.riwayahId),
          })
      : job.kind === 'hadith' || job.kind === 'recite'
        ? t('quran.tafsirDownloadStrip', {
            defaultValue: 'Downloading {{name}} · {{pct}}%',
            name: jobDisplayName(job),
            pct,
          })
      : job.kind === 'audio'
        ? t('quran.reciterDownloadStrip', {
            defaultValue: 'Downloading {{name}} · {{pct}}%',
            name: findReciter(job.reciterId).name,
            pct,
          })
        : t('quran.surahDownloadStrip', {
            defaultValue: 'Downloading {{surah}} · {{pct}}%',
            surah: jobSurahName(job.surah),
            pct,
          });

  return (
    <View
      style={[
        styles.strip,
        {
          backgroundColor: palette.card,
          borderBottomColor: palette.border,
          paddingTop: top + STRIP_PADDING_TOP,
        },
      ]}>
      <View style={styles.stripRow}>
        <Pressable
          testID="quran-download-strip-open"
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={t('downloads.title', 'Manage downloads')}
          hitSlop={8}
          style={styles.stripOpen}
          onPress={openDownloads}>
          <Text
            style={[styles.stripLabel, { color: palette.muted }]}
            numberOfLines={1}>
            {label}
          </Text>
        </Pressable>
        {/* Two answers to a line that stays for minutes: stop it, or
            stop looking at it. A mushaf or a whole reciter is a long
            download, and the reader who started it on purpose does not
            need the top of every page telling them so until it is done. */}
        <View style={styles.stripActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.hide', 'Hide')}
            hitSlop={10}
            onPress={() => hideQuranDownloadStrip()}>
            <Text style={[styles.stripCancel, { color: palette.muted }]}>
              {t('common.hide', 'Hide')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel', 'Cancel')}
            hitSlop={10}
            onPress={() => cancelQuranDownload()}>
            <Text style={[styles.stripCancel, { color: palette.accentSolid }]}>
              {t('common.cancel', 'Cancel')}
            </Text>
          </Pressable>
        </View>
      </View>
      {/* The bar opens the page too; the words above are what a screen
          reader is given for it. */}
      <Pressable accessible={false} hitSlop={STRIP_TRACK_SLOP} onPress={openDownloads}>
        <View style={[styles.stripTrack, { backgroundColor: palette.accentBg }]}>
          <View
            style={[
              styles.stripFill,
              { width: `${pct}%`, backgroundColor: palette.accentSolid },
            ]}
          />
        </View>
      </Pressable>
    </View>
  );
}

/**
 * The same strip, for a download that has stopped.
 *
 * Deliberately the same shape and the same place: it is the download the
 * reader was already watching, in the state it is now in, rather than a
 * new kind of message somewhere else. The bar is drawn where it got to,
 * because that is the fact the report says nobody could see.
 */
function StoppedStrip({
  job,
  done,
  total,
  top,
}: {
  job: QuranDownloadJob;
  done: number;
  total: number;
  top: number;
}) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — riwayahLabel() (i18n.t  [src/i18n/index.ts); findReciter() (decoded); jobSurahName() (i18n.language  [src/i18n/index.ts)
  // (tools/compiler-impure.js; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const openDownloads = useOpenDownloads();
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const name =
    job.kind === 'fonts'
      ? fontSetOf(job) === 'v2'
        ? t('downloads.mushaf', 'Mushaf pages')
        : t('tajweed.downloadsRow', 'Tajweed colours')
      : job.kind === 'tafsir'
        ? findTafsirEdition(job.editionId)?.label ?? job.editionId
      : job.kind === 'translation'
        ? findTranslationEdition(job.editionId)?.label ?? job.editionId
      : job.kind === 'wordMeanings'
        ? t('downloads.wordMeanings', 'Arabic word meanings')
      : job.kind === 'wordStudy'
        ? t('downloads.wordStudy', 'Word meanings and grammar')
      : job.kind === 'riwayah'
        ? riwayahLabel(job.riwayahId)
      : job.kind === 'hadith' || job.kind === 'recite'
        ? jobDisplayName(job)
        : job.kind === 'audio'
          ? findReciter(job.reciterId).name
          : jobSurahName(job.surah);
  return (
    <View
      style={[
        styles.strip,
        {
          backgroundColor: palette.card,
          borderBottomColor: palette.border,
          paddingTop: top + STRIP_PADDING_TOP,
        },
      ]}>
      <View style={styles.stripRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityHint={t('downloads.title', 'Manage downloads')}
          hitSlop={8}
          style={styles.stripOpen}
          onPress={openDownloads}>
          <Text
            style={[styles.stripLabel, { color: palette.muted }]}
            numberOfLines={1}>
            {t('quran.downloadStoppedStrip', {
              defaultValue: '{{name}} stopped at {{pct}}% · kept',
              name,
              pct,
            })}
          </Text>
        </Pressable>
        <View style={styles.stripActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(
              'quran.listenDownloadResume',
              'Continue downloading',
            )}
            hitSlop={10}
            onPress={() => resumeQuranDownload()}>
            <Text
              style={[styles.stripCancel, { color: palette.accentSolid }]}
              numberOfLines={1}>
              {t('quran.listenDownloadResume', 'Continue downloading')}
            </Text>
          </Pressable>
          {/* The glyph, not the word: two verbs side by side on a phone
              is where this row runs out of width, and the one that takes
              the offer away is the one that can be a symbol. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.dismiss', 'Dismiss')}
            hitSlop={10}
            onPress={() => dismissResumableJob()}>
            <Text style={[styles.stripCancel, { color: palette.muted }]}>
              ✕
            </Text>
          </Pressable>
        </View>
      </View>
      <Pressable accessible={false} hitSlop={STRIP_TRACK_SLOP} onPress={openDownloads}>
        <View style={[styles.stripTrack, { backgroundColor: palette.accentBg }]}>
          <View
            style={[
              styles.stripFill,
              { width: `${pct}%`, backgroundColor: palette.muted },
            ]}
          />
        </View>
      </Pressable>
    </View>
  );
}

/** The strip's own breathing room above its row, dp. */
const STRIP_PADDING_TOP = 6;
/** The bar is 3 dp tall; this is what makes it something a finger can press. */
const STRIP_TRACK_SLOP = { top: 6, bottom: 12 };

const styles = StyleSheet.create({
  strip: {
    paddingHorizontal: SPACING.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  stripOpen: { flexShrink: 1, flexGrow: 1 },
  stripLabel: {
    fontSize: TYPE.label.fontSize,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  stripCancel: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  stripActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  stripTrack: { height: 3, overflow: 'hidden' },
  stripFill: { height: '100%' },
});

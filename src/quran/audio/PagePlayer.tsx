/**
 * The recitation's controls on the muṣḥaf: in the strip under the page, in
 * the page slider's place, or a pill over its foot where there is no strip
 * (recite/pageBar.tsx). The page keeps its box when a recitation begins and
 * when it ends; the card this replaces (MiniPlayer, still the verse list's)
 * took its height from the page, which was laid out again, smaller, for it.
 *
 * The slider is out of reach meanwhile, so the bar's words open the two
 * things it cannot hold as buttons: going to a page, and the reciter.
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChoiceSheet } from '../../components/ui/ChoiceSheet';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useLastOf } from '../../hooks/useEnterExit';
import { cardEdgeStyle } from '../../theme/chrome';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { findSurah } from '../quran';
import { useQuranPrefs } from '../quranState';
import { BarButton, PILL_ROOM, useBarLook, usePageBar, usePillRoom } from '../recite/pageBar';
import { surahName } from '../surahName';
import {
  pausePlayback,
  resumePlayback,
  skipToNextAyah,
  skipToPreviousAyah,
  stopPlayback,
  usePlaybackStatus,
} from './playback';
import { CloseIcon, NextIcon, PauseIcon, PlayIcon, PreviousIcon } from './PlaybackIcons';
import { ReciterPickerSheet } from './ReciterPickerSheet';
import { reciterName } from './reciterName';
import { findReciter } from './reciters';
import { useProgressWhileActive } from './useProgressWhileActive';
import { WholeSurahNotice } from './WholeSurahNotice';

export function PagePlayer({ page, onPressPage }: { page: number; onPressPage: () => void }) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — findReciter() (decoded)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t, i18n } = useTranslation();
  const { active, reciterId } = usePlaybackStatus();
  const [open, setOpen] = useState<'menu' | 'reciter' | null>(null);
  usePageBar(active ? <Playing page={page} onPressWords={() => setOpen('menu')} /> : null, 'playing', active ? { rail: <PlayingUpright /> } : null);

  // Both sheets are windows of their own: hidden first when the recitation
  // stops, and dropped on the next commit, or one dismissed but never taken
  // down goes on swallowing every touch.
  useEffect(() => {
    if (!active) setOpen(null);
  }, [active]);
  if (!active && !open) return null;
  const meta = active ? findSurah(active.surah) : null;
  return (
    <>
      <ChoiceSheet
        visible={active != null && open === 'menu'}
        onClose={() => setOpen(o => (o === 'menu' ? null : o))}
        title={active && meta ? `${surahName(meta, i18n.language)} ${ref(active)}` : ''}
        choices={[
          { id: 'page', title: t('quran.jumpToPage', 'Go to page'), subtitle: t('quran.pageShort', { defaultValue: 'p. {{page}}', page }), onPress: onPressPage },
          { id: 'reciter', title: t('quran.chooseReciter', 'Choose reciter'), subtitle: reciterName(findReciter(reciterId), i18n.language), onPress: () => setOpen('reciter') },
        ]}
      />
      <ReciterPickerSheet visible={active != null && open === 'reciter'} onClose={() => setOpen(null)} />
    </>
  );
}

/** 78:3, kept in that order inside an Arabic line. */
const ref = (at: { surah: number; ayah: number }) => `\u2066${at.surah}:${at.ayah}\u2069`;

function Playing({ page, onPressWords }: { page: number; onPressWords: () => void }) {
  // Left as written, not compiled: as PagePlayer, findReciter() (decoded).
  'use no memo';
  const { t, i18n } = useTranslation();
  const { chrome, small } = useBarLook();
  const { active: now, playing, loading, reciterId, looping, range } = usePlaybackStatus();
  // Closed, it is drawn on its way out with the words it had (pageBar.tsx).
  const active = useLastOf(now);
  const prefs = useQuranPrefs();
  if (!active) return null;
  const meta = findSurah(active.surah);
  const name = meta ? surahName(meta, i18n.language) : '';
  // Speed and repeat are set in a sheet and easily left on: they say so
  // here, before the reciter, whose name is what a narrow strip cuts.
  const again = looping
    ? '↻ ∞'
    : range && range.rounds > 1
      ? `↻ ${range.round}/${range.rounds}`
      : prefs.repeat.eachAyah > 1
        ? `↻ ${prefs.repeat.eachAyah}`
        : null;
  const said = loading
    ? [t('quran.buffering', 'Buffering…')]
    : [
        ref(active),
        t('quran.pageShort', { defaultValue: 'p. {{page}}', page }),
        prefs.playbackRate !== 1 ? `${prefs.playbackRate}×` : null,
        again,
        reciterName(findReciter(reciterId), i18n.language),
      ].filter(s => s != null);
  return (
    <>
      <Pressable
        testID="page-player-words"
        accessibilityRole="button"
        accessibilityLabel={[name, ...said].join(', ')}
        hitSlop={{ top: 8, bottom: 8 }}
        onPress={onPressWords}
        style={({ pressed }) => [styles.words, !small && styles.fill, pressed && styles.pressed]}>
        <Text style={[styles.title, { color: chrome.ink }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {name}
        </Text>
        <Text testID="page-player-sub" style={[styles.sub, { color: chrome.muted }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {said.join(' · ')}
        </Text>
        <Progress />
      </Pressable>
      {/* Previous, play, next: left to right in every language, as media
          controls are on both platforms. */}
      <View style={styles.transport}>
        <BarButton testID="page-player-previous" label={t('quran.previousAyah', 'Previous ayah')} icon={p => <PreviousIcon {...p} />} onPress={() => void skipToPreviousAyah()} />
        <BarButton
          testID="page-player-play"
          on
          label={playing ? t('quran.pause', 'Pause') : t('quran.play', 'Play')}
          icon={p => (playing ? <PauseIcon {...p} /> : <PlayIcon {...p} />)}
          onPress={() => void (playing ? pausePlayback() : resumePlayback())}
        />
        <BarButton testID="page-player-next" label={t('quran.nextAyah', 'Next ayah')} icon={p => <NextIcon {...p} />} onPress={() => void skipToNextAyah()} />
      </View>
      <BarButton testID="page-player-stop" label={t('quran.stopPlayback', 'Stop playback')} icon={p => <CloseIcon {...p} />} tint={chrome.muted} onPress={() => void stopPlayback()} />
    </>
  );
}

/**
 * The buttons alone, one under another, for the margin of a phone on its side:
 * the surah and the page are in the row at the top there, the reciter is in an
 * āyah's sheet, and the page number opens the going to a page.
 */
function PlayingUpright() {
  const { t } = useTranslation();
  const { chrome } = useBarLook();
  const { playing, loading } = usePlaybackStatus();
  return (
    <>
      <BarButton testID="page-player-stop" label={t('quran.stopPlayback', 'Stop playback')} icon={p => <CloseIcon {...p} />} tint={chrome.muted} onPress={() => void stopPlayback()} />
      <BarButton testID="page-player-previous" label={t('quran.previousAyah', 'Previous ayah')} icon={p => <PreviousIcon {...p} />} onPress={() => void skipToPreviousAyah()} />
      <BarButton
        testID="page-player-play"
        on
        label={loading ? t('quran.buffering', 'Buffering…') : playing ? t('quran.pause', 'Pause') : t('quran.play', 'Play')}
        icon={p => (loading ? <ActivityIndicator size="small" color={p.color} /> : playing ? <PauseIcon {...p} /> : <PlayIcon {...p} />)}
        onPress={() => void (playing ? pausePlayback() : resumePlayback())}
      />
      <BarButton testID="page-player-next" label={t('quran.nextAyah', 'Next ayah')} icon={p => <NextIcon {...p} />} onPress={() => void skipToNextAyah()} />
    </>
  );
}

/** How far the āyah is: by itself, as it is redrawn twice a second. */
function Progress() {
  const { chrome } = useBarLook();
  const { position, duration } = useProgressWhileActive(500);
  const at = duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0;
  return (
    <View style={[styles.track, { backgroundColor: chrome.control }]}>
      <View style={[styles.at, { backgroundColor: chrome.accent, width: `${at * 100}%` }]} />
    </View>
  );
}

/**
 * Why it stopped: an āyah that is not downloaded with no connection (#30), or
 * a whole-surah recitation that is not on the device, with its download. Too
 * much for the strip, and it lies over the foot of the page for the same
 * reason the bar does. `raised`: above the pill.
 */
export function PagePlayerNotice({ raised, railFits = false }: { raised: boolean; railFits?: boolean }) {
  const overPill = usePillRoom(raised, railFits) > 0;
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { active, gap, needsDownload } = usePlaybackStatus();
  if (!active || (!gap && !needsDownload)) return null;
  return (
    <View pointerEvents="box-none" style={[styles.noticeWrap, overPill && styles.raised]}>
      <View testID="page-player-notice" accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
        {needsDownload ? (
          <WholeSurahNotice reciterId={needsDownload.reciterId} missingSurah={needsDownload.surah} reason={needsDownload.reason} />
        ) : null}
        {gap ? (
          <Text style={[styles.gap, { color: palette.danger }]}>
            {t('quran.audioGap', {
              defaultValue: '{{surah}} {{ayah}} is not downloaded — connect, or download this surah for offline use.',
              surah: findSurah(gap.surah)?.romanized ?? gap.surah,
              ayah: gap.ayah,
            })}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  words: { flexShrink: 1, minWidth: 0 },
  fill: { flexGrow: 1 },
  pressed: { opacity: 0.7 },
  title: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  sub: { fontSize: TYPE.caption.fontSize, fontVariant: ['tabular-nums'] },
  track: { height: 2, marginTop: 2, borderRadius: 1, overflow: 'hidden' },
  at: { height: '100%' },
  transport: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, direction: 'ltr', flexShrink: 0 },
  noticeWrap: { position: 'absolute', start: SPACING.md, end: SPACING.md, bottom: SPACING.sm, alignItems: 'center' },
  raised: { bottom: SPACING.sm + PILL_ROOM },
  notice: { maxWidth: 480, borderRadius: RADIUS.lg, padding: SPACING.md, gap: SPACING.sm },
  gap: { fontSize: TYPE.label.fontSize, lineHeight: 16 },
});

/**
 * What is going on — a recitation, a download, or both — over the top of
 * whichever page is on show.
 *
 * ── WHY IT IS ON EVERY SCREEN ─────────────────────────────────────────
 *
 * Playback outlives the page it was started from, and so does a download.
 * Someone begins a surah in Tilawah, goes to look at tomorrow's Fajr, and
 * the recitation is now a thing happening to them with no control in reach.
 * So it is mounted by the navigators, once for every tab and every pushed
 * page, and decides for itself what it has to say there.
 *
 * ── WHY IT LIES OVER THE PAGE ─────────────────────────────────────────
 *
 * There were two of these, and both stood IN the page: a playback bar on
 * every screen and a download line on three. Each pushed the page down when
 * it came and pulled it up when it went, so the row under a finger moved
 * because a file had finished; and the two together, each clearing the
 * status bar for itself, took a fifth of a small phone. Now nothing on any
 * page moves: it is one card, floating, with a row for each.
 *
 * ── AND WHY IT FOLDS ──────────────────────────────────────────────────
 *
 * What floats covers, and the top of a page is where its buttons are. So the
 * card is open only while it is news or in use (`topActivityState.ts`), and is
 * otherwise a pill in the strip between the camera and the page, which no
 * page draws in: headphones and the ayah, a cloud and how far the download
 * has got. A press opens it again, a flick up folds it. With a screen reader
 * on it stays open: a control that leaves by itself is one that is lost.
 */
import { NavigationRouteContext, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { HeaderHeightContext } from '@react-navigation/elements';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppPalette } from '../hooks/useAppPalette';
import { useIsActive } from '../hooks/useIsActive';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useBookPanePadding } from '../native/FoldPosture';
import { useVerticalBarInsets } from '../native/VerticalBar';
import { CloseIcon, PauseIcon, PlayIcon, ReaderIcon, TilawahIcon } from '../quran/audio/PlaybackIcons';
import { pausePlayback, resumePlayback, stopPlayback, usePlaybackStatus } from '../quran/audio/playback';
import { useProgressWhileActive } from '../quran/audio/useProgressWhileActive';
import { findPageForAyah } from '../quran/pages';
import { findSurah } from '../quran/quran';
import {
  countless,
  dismissResumableJob,
  hideQuranDownloadStrip,
  jobDisplayName,
  resumeQuranDownload,
  stripShowsRun,
  type QuranDownloadState,
} from '../quran/quranDownloadManager';
import { useQuranPrefs } from '../quran/quranState';
import { useQuranDownloadRun } from '../quran/useQuranDownloadRun';
import { desktopLayout } from '../responsive/breakpoints';
import { useWindowSize } from '../responsive/windowSize';
import { useTilawahView } from '../screens/home/tilawah/tilawahView';
import { cardEdgeStyle } from '../theme/chrome';
import { CloudDownloadIcon } from '../theme/icons';
import { CARD_SHADOW, RADIUS, SPACING } from '../theme/tokens';
import { TYPE } from '../theme/typography';
import { FOLD_AFTER_MS, foldTopActivity, noteTopActivity, openTopActivity, useTopActivityOpen } from './topActivityState';
import type { RootStackParamList } from './types';
import { MomentNotice } from '../moments/MomentNotice';
import { useShownMoment } from '../moments/momentStore';
import { useEnterExit } from '../hooks/useEnterExit';
import { useScreenReader } from '../hooks/useScreenReader';

/**
 * Routes the navigators' copy stays off altogether. `Home` hosts the tabs,
 * which draw their own; the first-run flow is not a place for a player; and
 * the reader mounts its own copy, because only it knows where its header is.
 */
const NOT_HERE: ReadonlySet<string> = new Set([
  'Home',
  'Onboarding',
  'QuranSurah',
]);

/** Where the recitation has its own controls: the player, and the readers' own. */
const OWN_PLAYER: ReadonlySet<string> = new Set([
  'QuranListen',
  'QuranSurah',
]);

/** Where the downloads are listed already. */
const OWN_DOWNLOADS: ReadonlySet<string> = new Set([
  'SettingsDownloads',
]);

/**
 * Where a download that STOPPED is still said (#55): on the Quran's pages,
 * as before. One that runs is said everywhere, because it is going on; one
 * that waits for its reader is not worth a pill over the prayer times.
 */
const TELLS_STOPPED: ReadonlySet<string> = new Set([
  'QuranTab',
  'QuranListen',
  'QuranSurah',
]);

type Props = {
  /** The navigator's header floats over the page (iOS), so the card starts below it. */
  underTransparentHeader?: boolean;
  /** Nothing stands between the status bar and the page: no header, or a reader in full screen. */
  headerless?: boolean;
  /**
   * Mounted by a screen rather than by the navigators, at `top` of the view
   * it is in: the muṣḥaf reader, and Today in the desktop layout,
   * whose top bar is content (the navigators' copy stands down for both).
   */
  top?: number;
  /**
   * Where the pill stands under a header, whose foot has no strip to spare:
   * at the end of the line, because a page there opens with a centred
   * heading or with one that leads. The muṣḥaf is the other way about, a
   * name at either side and nothing between them.
   */
  pillAt?: 'center' | 'end';
};

/**
 * The gate, and nothing else. It is mounted on every screen of both
 * navigators — six tabs that never unmount, and every pushed page — so it
 * only reads two stores. The poller that asks the native player for its
 * position lives in the row that draws it, on the one screen on show.
 */
export function TopActivity({ top, ...props }: Props) {
  // The context, not `useRoute()`: the hook throws where there is no route,
  // and the reader that mounts this is also drawn by itself.
  const name = useContext(NavigationRouteContext)?.name ?? '';
  // Focused AND foregrounded: in a pocket there is nothing to draw for.
  const focused = useIsActive();
  const { active } = usePlaybackStatus();
  const run = useQuranDownloadRun();
  const own = top != null;
  const here =
    focused &&
    (own ||
      (!NOT_HERE.has(name) &&
        // Today draws its own only in the desktop layout (HomeScreen): a
        // phone's browser has the navigators' copy, as the phone has.
        !(desktopLayout && name === 'TodayTab')));

  const playing = active != null;
  // Today turned to its Tilawah side is a player too.
  const tilawahOnToday = useTilawahView() && name === 'TodayTab';
  const showsPlaying = here && playing && !OWN_PLAYER.has(name) && !tilawahOnToday;
  const running = stripShowsRun(run);
  const stopped = !run.running && run.last?.interrupted === true && TELLS_STOPPED.has(name);
  const showsDownload = here && (running || stopped) && !OWN_DOWNLOADS.has(name);

  useEffect(() => {
    if (!focused) return;
    noteTopActivity({ playing, showsPlaying, downloading: run.running != null, showsDownload });
  }, [focused, playing, showsPlaying, run.running, showsDownload]);

  // What a log is answered with stands under it, wherever the reader is.
  // Kept while it leaves: it goes the way it came.
  const saysMoment = useEnterExit(useShownMoment()).drawn != null && here;

  if (!showsPlaying && !showsDownload && !saysMoment) return null;
  return (
    <Floating {...props} top={top} playback={showsPlaying} download={showsDownload ? run : null} moment={saysMoment} />
  );
}

/** The page's own strip above its content, between the camera and the page. */
const PILL_H = 22;

function Floating({
  underTransparentHeader,
  headerless,
  top,
  pillAt = 'end',
  playback,
  download,
  moment,
}: Props & { playback: boolean; download: QuranDownloadState | null; moment: boolean }) {
  const insets = useSafeAreaInsets();
  // The context rather than `useHeaderHeight()`: the hook throws where no
  // header is mounted, and this renders on every screen.
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const open = useTopActivityOpen();
  const reduceMotion = useReduceMotion();
  const column = useVerticalBarInsets();
  const book = useBookPanePadding(useWindowSize().width);
  const readerOn = useScreenReader();
  const any = playback || download != null;
  const shown = open || readerOn;

  // Where the page begins. A tab without a header, and a pushed page without
  // one, begin under the status bar; under a header that floats, below it;
  // under one in flow, at the view's own top.
  const bare = headerless ?? (top == null && headerHeight === 0);
  const from = top ?? (bare ? insets.top : underTransparentHeader ? headerHeight : 0);
  // Up into the strip under the camera where there is one to spare: the clock
  // is at the side, and the page's first line then stays clear of the pill.
  const lift = !bare ? 0 : from >= 40 ? 8 : from >= 24 ? 4 : 0;

  // Fold by itself. Any touch on the card starts the wait again.
  const [touched, setTouched] = useState(0);
  useEffect(() => {
    if (!open || readerOn) return undefined;
    const timer = setTimeout(foldTopActivity, FOLD_AFTER_MS);
    return () => clearTimeout(timer);
  }, [open, readerOn, touched]);

  // Comes in on a change and not on a new screen: the next page's copy is
  // the same card, still there.
  const [enter] = useState(() => new Animated.Value(1));
  const was = useRef(shown);
  useEffect(() => {
    if (was.current === shown) return;
    was.current = shown;
    if (reduceMotion) return;
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 180, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [shown, reduceMotion, enter]);

  const flick = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_e, g) => (g.dy < 0 ? foldTopActivity() : openTopActivity()),
      }),
    [],
  );

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.layer,
        column,
        book,
        { top: from + (shown || !any ? SPACING.xs : (bare ? 0 : 2) - lift) },
      ]}>
      {/* The sides are the bar's and the crease's; the pill's own margin is inside them. */}
      {any ? (
      <Animated.View
        {...flick.panHandlers}
        style={[
          shown ? styles.cardWidth : !bare && pillAt === 'end' ? styles.pillEnd : null,
          {
            opacity: enter,
            transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }],
          },
        ]}>
        {shown ? (
          <Card playback={playback} download={download} onTouch={() => setTouched(n => n + 1)} />
        ) : (
          <Pill playback={playback} download={download} />
        )}
      </Animated.View>
      ) : null}
      {moment ? <MomentNotice readerOn={readerOn} /> : null}
    </View>
  );
}

/** What a run is called, how far it is, and whether it has stopped. Null for one that is nothing to say. */
function describe(run: QuranDownloadState) {
  const job = run.running ?? run.last?.job;
  if (!job) return null;
  const { done, total } = run.running ? run.progress : (run.last ?? run.progress);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return { job, name: jobDisplayName(job), pct, uncounted: run.running != null && countless(job), stopped: !run.running };
}

function Pill({ playback, download }: { playback: boolean; download: QuranDownloadState | null }) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — jobDisplayName() (i18n.t)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { active, playing } = usePlaybackStatus();
  const down = download ? describe(download) : null;
  const surah = active ? findSurah(active.surah) : undefined;
  const says = [
    playback && active ? `${surah?.romanized ?? ''} ${active.surah}:${active.ayah}` : null,
    down ? `${down.name} ${down.pct}%` : null,
  ].filter(Boolean);
  return (
    <Pressable
      testID="top-activity-pill"
      accessibilityRole="button"
      accessibilityLabel={says.join(', ')}
      accessibilityState={{ expanded: false }}
      // Up and to the sides: below it is the page.
      hitSlop={{ top: 12, bottom: 8, left: 16, right: 16 }}
      onPress={openTopActivity}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: palette.card },
        cardEdgeStyle(palette),
        CARD_SHADOW,
        pressed && styles.pressed,
      ]}>
      {playback && active ? (
        <View style={styles.pillPart}>
          <TilawahIcon color={String(playing ? palette.accentSolid : palette.mutedSolid)} size={13} />
          <Text style={[styles.pillText, { color: palette.text }]} maxFontSizeMultiplier={1.2}>
            {`${active.surah}:${active.ayah}`}
          </Text>
        </View>
      ) : null}
      {playback && active && down ? <View style={[styles.pillRule, { backgroundColor: palette.border }]} /> : null}
      {down ? (
        <View style={styles.pillPart}>
          <CloudDownloadIcon color={down.stopped ? palette.mutedSolid : palette.accentSolid} size={14} />
          {down.uncounted ? null : (
            <Text style={[styles.pillText, { color: palette.text }]} maxFontSizeMultiplier={1.2}>
              {t('downloads.percent', { defaultValue: '{{pct}}%', pct: down.pct })}
            </Text>
          )}
        </View>
      ) : null}
    </Pressable>
  );
}

function Card({
  playback,
  download,
  onTouch,
}: {
  playback: boolean;
  download: QuranDownloadState | null;
  onTouch: () => void;
}) {
  const { palette } = useAppPalette();
  return (
    <View
      testID="top-activity-card"
      // Asked of every press on the way down, a finger's or a mouse's, and never taken.
      onStartShouldSetResponderCapture={() => {
        onTouch();
        return false;
      }}
      // Two views: iOS clips a shadow with the corners it belongs to.
      style={[styles.lifted, { backgroundColor: palette.card }, CARD_SHADOW]}>
      <View style={[styles.card, { backgroundColor: palette.card }, cardEdgeStyle(palette)]}>
        {playback ? <PlaybackRow /> : null}
        {download ? <DownloadRow run={download} /> : null}
      </View>
    </View>
  );
}

function PlaybackRow() {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { active, playing, loading } = usePlaybackStatus();
  const { position, duration } = useProgressWhileActive(500);
  const riwayah = useQuranPrefs().riwayah;

  // The gate has answered this already; between its render and this one
  // playback can stop, and a row with nothing to name draws nothing.
  if (!active) return null;

  // The line is the SURAH, not the ayah. An ayah is six seconds, and a line
  // that fills and empties every six seconds is a flicker: in ayahs, refined
  // by how far into this one, because nothing knows how long a surah runs
  // until it has been played.
  const surah = findSurah(active.surah);
  const withinAyah = duration > 0 ? position / duration : 0;
  const ratio = surah
    ? Math.max(
        0,
        Math.min(1, (active.ayah - 1 + withinAyah) / surah.ayahCount),
      )
    : 0;
  const toPlayer = () => {
    foldTopActivity();
    navigation.navigate('QuranListen');
  };

  return (
    <View>
      <View style={styles.row}>
        {/* The name leads: "what is playing" is what a glance up here asks. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('quran.listenTitle', 'Tilawah')}
          onPress={toPlayer}
          style={styles.namePress}>
          <Text maxFontSizeMultiplier={1.4} numberOfLines={1} style={[styles.name, { color: palette.text }]}>
            {loading ? t('quran.buffering', 'Buffering…') : `${surah?.romanized ?? ''} ${active.surah}:${active.ayah}`}
          </Text>
        </Pressable>
        {/* The muṣḥaf, open at the ayah being recited. */}
        <RowButton
          label={t('quran.openInReader', 'Open in the reader')}
          onPress={() => {
            foldTopActivity();
            navigation.navigate('QuranSurah', {
              surahNumber: active.surah,
              initialPage: findPageForAyah(active.surah, active.ayah, riwayah),
              scrollToAyah: active.ayah,
            });
          }}>
          <ReaderIcon color={palette.textSolid} size={16} />
        </RowButton>
        <RowButton label={t('quran.listenTitle', 'Tilawah')} onPress={toPlayer}>
          <TilawahIcon color={String(palette.accentSolid)} size={16} />
        </RowButton>
        <RowButton
          filled
          label={playing ? t('quran.pause', 'Pause') : t('quran.play', 'Play')}
          onPress={() => {
            void (playing ? pausePlayback() : resumePlayback());
          }}>
          {playing ? (
            <PauseIcon color={String(palette.accentSolid)} size={16} />
          ) : (
            <PlayIcon color={String(palette.accentSolid)} size={16} />
          )}
        </RowButton>
        <RowButton
          label={t('quran.stopPlayback', 'Stop playback')}
          onPress={() => {
            void stopPlayback();
          }}>
          <CloseIcon color={palette.mutedSolid} size={16} />
        </RowButton>
      </View>
      <Track ratio={ratio} />
    </View>
  );
}

/**
 * The download. Its name, its line and the cloud all open Settings ›
 * Downloads, where the run is listed with what it has fetched, what waits
 * behind it, how long is left, and Cancel. ✕ puts the row away for this run
 * and leaves the download alone; a cross that threw away a hundred megabytes
 * would be a trap.
 */
function DownloadRow({ run }: { run: QuranDownloadState }) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — jobDisplayName() (i18n.t)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const down = describe(run);
  if (!down) return null;
  const { name, pct, uncounted, stopped } = down;
  // Folded as it is left: it has done what it was opened for, and open it
  // would lie over the title and the way back of the page it leads to.
  const toDownloads = () => {
    foldTopActivity();
    navigation.navigate('SettingsDownloads');
  };
  const says = stopped
    ? t('quran.downloadStoppedStrip', { defaultValue: '{{name}} stopped at {{pct}}% · kept', name, pct })
    : uncounted
      ? t('quran.riwayahDownloading', { defaultValue: 'Downloading {{name}}', name })
      : t('quran.tafsirDownloadStrip', { defaultValue: 'Downloading {{name}} · {{pct}}%', name, pct });
  return (
    <View>
      <View style={styles.row}>
        <Pressable
          testID="top-activity-downloads"
          accessibilityRole="button"
          accessibilityLabel={says}
          accessibilityHint={t('downloads.title', 'Manage downloads')}
          onPress={toDownloads}
          style={[styles.namePress, styles.downloadName]}>
          {/* The number keeps its room: a long name gives way before it does. */}
          <Text maxFontSizeMultiplier={1.4} numberOfLines={1} style={[styles.name, styles.shrink, { color: palette.text }]}>
            {stopped ? says : name}
          </Text>
          {stopped || uncounted ? null : (
            <Text maxFontSizeMultiplier={1.4} style={[styles.name, { color: palette.muted }]}>
              {t('downloads.percent', { defaultValue: '{{pct}}%', pct })}
            </Text>
          )}
        </Pressable>
        {stopped ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('quran.listenDownloadResume', 'Continue downloading')}
            hitSlop={8}
            onPress={() => resumeQuranDownload()}
            style={({ pressed }) => [styles.words, pressed && styles.pressed]}>
            <Text maxFontSizeMultiplier={1.4} style={[styles.name, { color: palette.accentSolid }]}>{t('common.continue', 'Continue')}</Text>
          </Pressable>
        ) : null}
        <RowButton filled label={t('downloads.title', 'Manage downloads')} onPress={toDownloads}>
          <CloudDownloadIcon color={palette.accentSolid} size={17} />
        </RowButton>
        <RowButton
          label={stopped ? t('common.dismiss', 'Dismiss') : t('common.hide', 'Hide')}
          onPress={() => (stopped ? dismissResumableJob() : hideQuranDownloadStrip())}>
          <CloseIcon color={palette.mutedSolid} size={16} />
        </RowButton>
      </View>
      {/* The line opens it too; the words above are what a screen reader is given for it. */}
      <Pressable accessible={false} hitSlop={LINE_SLOP} onPress={toDownloads}>
        <Track ratio={uncounted ? 0 : pct / 100} quiet={stopped} />
      </Pressable>
    </View>
  );
}

function RowButton({
  label,
  onPress,
  filled = false,
  children,
}: {
  label: string;
  onPress: () => void;
  filled?: boolean;
  children: React.ReactNode;
}) {
  const { palette } = useAppPalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.btn, filled && { backgroundColor: palette.accentBg }, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

function Track({ ratio, quiet = false }: { ratio: number; quiet?: boolean }) {
  const { palette } = useAppPalette();
  return (
    <View style={[styles.track, { backgroundColor: palette.controlBg }]}>
      <View
        style={[
          styles.fill,
          { backgroundColor: quiet ? palette.mutedSolid : palette.accentSolid, width: `${ratio * 100}%` },
        ]}
      />
    </View>
  );
}

/** The line is 2 dp tall; this is what makes it something a finger can press. */
const LINE_SLOP = { top: 4, bottom: 8 };

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    start: 0,
    end: 0,
    alignItems: 'center',
    // Over the page and the strip behind the status bar (StatusBarBand).
    zIndex: 3,
  },
  pillEnd: { alignSelf: 'flex-end', marginEnd: SPACING.lg },
  cardWidth: { width: '100%', maxWidth: 480, paddingHorizontal: SPACING.sm },
  lifted: { borderRadius: RADIUS.lg },
  card: { borderRadius: RADIUS.lg, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingStart: SPACING.lg,
    paddingEnd: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
  },
  btn: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { paddingHorizontal: SPACING.sm, minHeight: 32, justifyContent: 'center' },
  pressed: { opacity: 0.55 },
  namePress: { flex: 1, minHeight: 32, justifyContent: 'center', marginEnd: SPACING.sm },
  downloadName: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: SPACING.sm },
  shrink: { flexShrink: 1 },
  name: { fontSize: TYPE.footnote.fontSize, fontWeight: '500', fontVariant: ['tabular-nums'] },
  track: { height: 2, width: '100%' },
  fill: { height: '100%' },
  pill: {
    height: PILL_H,
    borderRadius: PILL_H / 2,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  pillPart: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  pillText: { fontSize: TYPE.caption.fontSize, fontWeight: '600', fontVariant: ['tabular-nums'] },
  pillRule: { width: StyleSheet.hairlineWidth, height: 12 },
});

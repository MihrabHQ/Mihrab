/**
 * Today's other side: the recitation, where the prayer times are.
 *
 * It is laid out as the page it turns from. The hero is the player, on the
 * artwork of the reciter who is chosen, with the surah's name on the line
 * "Fajr in" has, the bar where the countdown stands and the transport under
 * it; and where the day's times are, the queue, or the surahs to start from.
 * With nothing playing it is no player: it offers to carry on with what was
 * last heard, or to start a new shuffle, over the surahs to begin from.
 *
 * The headphones stay exactly where they were pressed, so the same thumb
 * turns it back.
 *
 * In a window wide enough for two columns the player stands beside the list.
 */
import { memo, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SegmentedControl } from '../../../components/ui';
import { useConst } from '../../../hooks/useConst';
import { useAppPalette } from '../../../hooks/useAppPalette';
import { useFontScale } from '../../../hooks/useFontScale';
import { useIsActive } from '../../../hooks/useIsActive';
import { useReduceMotion } from '../../../hooks/useReduceMotion';
import { useVerticalBarInsets } from '../../../native/VerticalBar';
import type { RootStackParamList } from '../../../navigation/types';
import { SETTINGS_GLYPH } from '../SettingsChip';
import { ReaderIcon, ShuffleIcon } from '../../../quran/audio/PlaybackIcons';
import { ReciterPickerSheet } from '../../../quran/audio/ReciterPickerSheet';
import { WholeSurahNotice } from '../../../quran/audio/WholeSurahNotice';
import { useListenProgress } from '../../../quran/audio/listenProgress';
import {
  getPlaybackStatus,
  isListening,
  listenFrom,
  listenNextSurah,
  listenPreviousSurah,
  listenShuffled,
  pausePlayback,
  resumePlayback,
  skipToNextAyah,
  skipToPreviousAyah,
  upcomingSurahs,
  usePlaybackStatus,
} from '../../../quran/audio/playback';
import { reciterName } from '../../../quran/audio/reciterName';
import { useKeepAwake } from '../../../quran/keepAwakeLock';
import { findPageForAyah } from '../../../quran/pages';
import { SURAHS, type SurahIndex } from '../../../quran/quran';
import { surahName } from '../../../quran/surahName';
import { setQuranPrefs, useQuranPrefs } from '../../../quran/quranState';
import { useWindowSize } from '../../../responsive/windowSize';
import { RADIUS, SPACING } from '../../../theme/tokens';
import { useArtGround, type ArtInk } from './artGround';
import { TYPE } from '../../../theme/typography';
import { SurahListenRow } from '../../quran/SurahListenRow';
import {
  CoffeeIcon,
  formatClock,
  OptionChip,
  Scrubber,
  styles as player,
  TransportIcon,
} from '../../quran/tilawahParts';
import { useTilawahPlayer } from '../../quran/useTilawahPlayer';
import { ReciterArt } from './ReciterArt';
import { isRtlLanguage } from '../../../i18n/layoutDirection';
import { TILAWAH_TOGGLE, TilawahToggle, type ToggleSpot } from './TilawahToggle';
import { ChevronIcon } from '../../../theme/icons';

/** From this width the player and the list stand side by side. */
export const TWO_COLUMNS = 700;
/** The two columns' width at the most: a surah's name and its number belong together. */
const PAGE_MAX = 1180;
/**
 * Under this height, times the text's size, the page is LOW: the player gives
 * the list what it can do without (the artwork's band, the ayah's own bar) and
 * the headphones stand on the surah's line, not where they were pressed.
 * Without it a 640 dp phone had one row of its queue on screen.
 */
export const LOW_PAGE = 670;
/**
 * …and under this one the player goes up with the list. A 568 dp phone, or a
 * small one with its text set large, has the player and a row and a half; what
 * is left under it is no window to read a queue through.
 */
export const SCROLLS_WHOLE = 600;
/** The artwork over the surah's line, dp; and the least of it, where the headphones stand high. */
const ART_BAND = 36;
const ART_BAND_MIN = 4;
const TOP_ROW = 32;
/** The cog's box on the hero (SettingsChip), whose place beside the headphones the reader's icon takes. */
const COG = SETTINGS_GLYPH + 2 * SPACING.xs;

/** The player's own controls take the app's palette; here they stand on the artwork. */
function useArtPalette(ink: ArtInk) {
  const { palette } = useAppPalette();
  return useMemo(
    () => ({
      ...palette,
      text: ink.text,
      muted: ink.muted,
      controlBg: ink.chip,
      accentBg: ink.chipOn,
      accentSolid: ink.chipOnInk,
    }),
    [palette, ink],
  );
}

const Player = memo(function Player({
  spot,
  byReader = false,
  low: lowPage,
  width,
  wide,
  onBack,
}: {
  /** The headphones' place in this view, or null for the player's own corner. */
  spot: ToggleSpot | null;
  /** Without a `spot`: the headphones in the top row beside the reader's icon, not on the surah's line. */
  byReader?: boolean;
  /** See LOW_PAGE. */
  low: boolean;
  width: number;
  wide: boolean;
  onBack: () => void;
}) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — isListening() (listening)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const column = useVerticalBarInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const ground = useArtGround();
  const ink = ground.ink;
  const art = useArtPalette(ink);
  const bar = useMemo(() => ({ ...art, controlBg: ink.track, accentSolid: ink.text }), [art, ink]);
  const {
    status, progress, quranPrefs, reciter, listened, idle, riwayah,
    shownSurah, shownAyah, shownAyahCount, ayahRatio, surahRatio, seekSurah, seekAyah,
    togglePlay, shuffleOn, toggleShuffle, cycleRate, cycleSleep, sleepMinutes, sleepLabel,
  } = useTilawahPlayer();
  const [picking, setPicking] = useState(false);
  const keepAwake = quranPrefs.keepAwake;
  const looking = useIsActive();
  useKeepAwake(keepAwake && looking);

  const name = surahName(shownSurah, i18n.language);
  const voice = reciterName(reciter, i18n.language);
  const top = (wide ? 0 : insets.top) + SPACING.md;
  const [tall, setTall] = useState(0);
  const [low, setLow] = useState(0);
  // The surah's line is the headphones' line, where there is room over it for
  // the reciter; on Minimal, whose headphones are in the top row, under it.
  // Beside the list the player's controls stand at its foot.
  const over = spot ? spot.y + TILAWAH_TOGGLE / 2 : 0;
  const besideTop = spot != null && over < top + TOP_ROW + SPACING.sm;
  const line = wide
    ? Math.max(top + TOP_ROW, tall - low)
    : lowPage
      ? top + TOP_ROW + SPACING.xs
    : spot == null || besideTop
      ? top + TOP_ROW + ART_BAND
      : Math.max(top + TOP_ROW + ART_BAND_MIN, over - TITLE_LINE / 2);
  const beside = spot != null && !besideTop && Math.abs(over - (line + TITLE_LINE / 2)) < TILAWAH_TOGGLE;
  const room = line - top - TOP_ROW;
  // Beside Minimal's headphones stood the cog: the way into the reader is in
  // its place, on the right in every language. Not where there was none.
  const barAt = column?.paddingRight ?? 0; // rtl-safe: the vertical bar is on a physical side
  const cogAt = besideTop && spot ? spot.x + TILAWAH_TOGGLE + SPACING.md : null;
  const inCogs = cogAt != null && cogAt + COG <= width - barAt;
  const openReader = () =>
    navigation.navigate('QuranSurah', {
      surahNumber: shownSurah.number,
      initialPage: findPageForAyah(shownSurah.number, shownAyah, riwayah),
      scrollToAyah: shownAyah,
    });

  const reader = (
    <Pressable
      testID="today-tilawah-reader"
      accessibilityRole="button"
      accessibilityLabel={t('quran.openInReader', 'Open in the reader')}
      onPress={openReader}
      hitSlop={10}
      style={({ pressed }) => [pressed && styles.pressed]}>
      <ReaderIcon color={ink.text} size={20} />
    </Pressable>
  );

  return (
    <View
      style={[wide ? styles.panel : styles.hero]}
      onLayout={wide ? (e: LayoutChangeEvent) => setTall(e.nativeEvent.layout.height) : undefined}>
      <ReciterArt reciter={reciter} ground={ground} at={(top + TOP_ROW + line) / 2} />
      <View style={[styles.controls, { paddingTop: top }, column]}>
        <View
          style={[
            styles.topRow,
            besideTop && spot
              ? { paddingRight: Math.max(SPACING.xl, width - barAt - spot.x + SPACING.md) } // rtl-safe: the hero's top row has sides, not ends
              : null,
          ]}>
          {/* Whose voice: a choice, and it reads as one. */}
          <Pressable
            testID="today-tilawah-reciter"
            accessibilityRole="button"
            accessibilityLabel={`${t('quran.listenReciter', { defaultValue: 'Reciter' })}: ${voice}`}
            onPress={() => setPicking(true)}
            hitSlop={8}
            style={({ pressed }) => [styles.reciter, pressed && styles.pressed]}>
            <Text style={[styles.reciterName, { color: ink.text }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
              {voice}
            </Text>
            <ChevronIcon to="down" size={10} color={ink.muted} />
          </Pressable>
          <View style={styles.topIcons}>
          {spot == null && byReader ? <TilawahToggle on color={ink.text} ground={ink.chip} onPress={onBack} /> : null}
          {inCogs ? null : reader}
          </View>
        </View>

        <View style={{ height: Math.max(0, room) }} />
        <View onLayout={wide ? (e: LayoutChangeEvent) => setLow(e.nativeEvent.layout.height + SPACING.lg) : undefined}>
        <View style={[styles.title, beside && styles.titleBesideToggle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${name}. ${t('quran.listenTitle', { defaultValue: 'Tilawah' })}`}
            onPress={() => navigation.navigate('QuranListen')}
            hitSlop={6}
            style={({ pressed }) => [styles.titlePress, pressed && styles.pressed]}>
            <Text style={[styles.surah, { color: ink.text }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {name}
            </Text>
            <Text style={[styles.state, { color: ink.muted }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {idle
                ? listened
                  ? t('quran.tilawahAyahOf', {
                      defaultValue: 'Ayah {{done}} of {{total}}',
                      done: shownAyah,
                      total: shownAyahCount,
                    })
                  : t('quran.tilawahBegin', { defaultValue: 'Begin with' })
                : isListening()
                  ? t('quran.listenContinuous', { defaultValue: 'Playing through' })
                  : t('quran.listenNowPlaying', { defaultValue: 'Now playing' })}
            </Text>
          </Pressable>
          {spot == null && !byReader ? <TilawahToggle on color={ink.text} ground={ink.chip} onPress={onBack} /> : null}
        </View>

        {idle ? (
          <View style={styles.offers}>
            <Offer
              ink={ink}
              primary
              testID="today-tilawah-resume"
              icon={<TransportIcon kind="play" color={ink.chipOnInk} size={16} />}
              label={
                listened
                  ? t('quran.tilawahContinueListening', { defaultValue: 'Carry on listening' })
                  : t('common.play', { defaultValue: 'Play' })
              }
              onPress={togglePlay}
            />
            <Offer
              ink={ink}
              testID="today-tilawah-shuffle"
              icon={<ShuffleIcon color={ink.text} size={18} />}
              label={t('home.tilawahShuffleNew', 'Start a new shuffle')}
              onPress={() => void listenShuffled()}
            />
          </View>
        ) : (
          <>
        <View style={styles.bars}>
        <Scrubber
          ratio={surahRatio}
          onSeekRatio={seekSurah}
          palette={bar}
          label={t('quran.tilawahSurahSeek', { defaultValue: 'Move through the surah' })}
        />
        <View style={player.scrubTimes}>
          <Text style={[player.scrubCaption, { color: ink.muted }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {t('quran.tilawahAyahOf', {
              defaultValue: 'Ayah {{done}} of {{total}}',
              done: shownAyah,
              total: shownAyahCount,
            })}
          </Text>
          <Text style={[player.scrubTime, { color: ink.muted }]} maxFontSizeMultiplier={1.3}>
            {`${formatClock(progress.position)} / ${formatClock(progress.duration)}`}
          </Text>
        </View>
        {lowPage ? null : (
        <Scrubber
          minor
          ratio={ayahRatio}
          onSeekRatio={seekAyah}
          palette={bar}
          label={t('quran.listenSeek', { defaultValue: 'Seek within the ayah' })}
        />
        )}
        </View>

        <View style={[player.transport, styles.transport]}>
          <Step label={t('quran.listenPrevious', { defaultValue: 'Previous ayah' })} onPress={() => void skipToPreviousAyah()}>
            <ChevronIcon to="back" size={13} color={ink.muted} />
          </Step>
          <Step label={t('quran.tilawahPrevSurah', { defaultValue: 'Previous surah' })} onPress={() => void listenPreviousSurah()}>
            <TransportIcon kind="prev" color={ink.text} />
          </Step>
          <Pressable
            testID="today-tilawah-play"
            accessibilityRole="button"
            accessibilityLabel={
              status.playing ? t('common.pause', { defaultValue: 'Pause' }) : t('common.play', { defaultValue: 'Play' })
            }
            onPress={togglePlay}
            style={({ pressed }) => [styles.play, { backgroundColor: ink.chipOn }, pressed && styles.pressed]}>
            {status.loading ? (
              <ActivityIndicator size="small" color={ink.chipOnInk} />
            ) : (
              <TransportIcon kind={status.playing ? 'pause' : 'play'} color={ink.chipOnInk} size={24} />
            )}
          </Pressable>
          <Step label={t('quran.tilawahNextSurah', { defaultValue: 'Next surah' })} onPress={() => void listenNextSurah()}>
            <TransportIcon kind="next" color={ink.text} />
          </Step>
          <Step label={t('quran.listenNext', { defaultValue: 'Next ayah' })} onPress={() => void skipToNextAyah()}>
            <ChevronIcon size={13} color={ink.muted} />
          </Step>
        </View>

        <View style={player.optionsRow}>
          <OptionChip
            label={`${quranPrefs.playbackRate}×`}
            a11y={t('quran.listenSpeed', { defaultValue: 'Speed' })}
            onPress={cycleRate}
            palette={art}
          />
          <OptionChip
            label={sleepLabel}
            a11y={t('quran.listenSleep', { defaultValue: 'Sleep timer' })}
            on={sleepMinutes !== 0}
            onPress={cycleSleep}
            palette={art}
          />
          <OptionChip
            icon={<ShuffleIcon color={shuffleOn ? ink.chipOnInk : ink.text} size={19} />}
            a11y={t('quran.tilawahShuffle', { defaultValue: 'Shuffle surahs' })}
            on={shuffleOn}
            onPress={toggleShuffle}
            palette={art}
          />
          <OptionChip
            icon={<CoffeeIcon color={keepAwake ? ink.chipOnInk : ink.text} />}
            a11y={t('quran.tilawahKeepAwake', { defaultValue: 'Keep the screen on' })}
            on={keepAwake}
            onPress={() => setQuranPrefs({ keepAwake: !keepAwake })}
            palette={art}
          />
        </View>
          </>
        )}
        </View>
      </View>
      {spot ? (
        <View style={[styles.spot, { left: spot.x, top: spot.y }]}>
          <TilawahToggle on color={ink.text} ground={ink.chip} onPress={onBack} />
        </View>
      ) : null}
      {inCogs && spot ? <View style={[styles.spot, styles.cogs, { left: cogAt, top: spot.y }]}>{reader}</View> : null}
      <ReciterPickerSheet visible={picking} onClose={() => setPicking(false)} />
    </View>
  );
});

/** One of the two things to do while nothing plays. */
function Offer({
  ink,
  label,
  icon,
  primary = false,
  testID,
  onPress,
}: {
  ink: ArtInk;
  label: string;
  icon: React.ReactNode;
  primary?: boolean;
  testID: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.offer,
        { backgroundColor: primary ? ink.chipOn : ink.chip },
        pressed && styles.pressed,
      ]}>
      {icon}
      <Text
        style={[styles.offerLabel, { color: primary ? ink.chipOnInk : ink.text }]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </Pressable>
  );
}

function Step({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => [player.transportBtn, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

type Shown = 'queue' | 'surahs';

const Surahs = memo(function Surahs({
  bottom,
  above,
}: {
  bottom: number;
  /** The player, where it goes up with the list. */
  above: React.ReactElement | null;
}) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — upcomingSurahs(), isListening() (order, listening)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const column = useVerticalBarInsets();
  const status = usePlaybackStatus();
  const listened = useListenProgress();
  const shuffled = useQuranPrefs().shuffleSurahs;
  const [shown, setShown] = useState<Shown>('queue');
  const now = status.active?.surah ?? listened?.surah ?? 1;
  // Nothing playing has no queue: the surahs, to start from.
  const idle = status.active == null;
  const queue = !idle && shown === 'queue';
  // A passage played from the reader stops where it was asked to: nothing
  // comes after it.
  const rows: SurahIndex[] = queue
    ? [now, ...(isListening() ? upcomingSurahs(now, shuffled) : [])].flatMap(n => SURAHS[n - 1] ?? [])
    : [...SURAHS];
  const listen = useCallback((surah: number) => void listenFrom(surah, 1), []);
  // The first of the queue is the one being heard: its row is the play
  // button's, and never starts it over.
  const carryOn = useCallback(() => {
    if (getPlaybackStatus().playing) void pausePlayback();
    else void resumePlayback();
  }, []);
  const insets = useSafeAreaInsets();
  const scrollY = useConst(() => new Animated.Value(0));
  const onScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }),
    [scrollY],
  );
  const shownIn = useConst(() => new Animated.Value(above ? 1 : 0));
  useEffect(() => {
    Animated.timing(shownIn, { toValue: 1, duration: 160, useNativeDriver: true }).start();
  }, [shownIn]);
  return (
    <Animated.View style={[styles.listSide, above ? null : column, { backgroundColor: palette.bg, opacity: shownIn }]}>
      <Animated.FlatList
        onScroll={above ? onScroll : undefined}
        // Another list, from its top.
        key={idle ? 'idle' : shown}
        data={rows}
        keyExtractor={s => String(s.number)}
        renderItem={({ item, index }) => (
          <SurahListenRow
            surah={item}
            name={surahName(item, i18n.language)}
            note={queue && index === 0 ? t('quran.listenNowPlaying', { defaultValue: 'Now playing' }) : undefined}
            on={!idle && item.number === now}
            onPress={queue && index === 0 ? carryOn : listen}
            last={index === rows.length - 1}
          />
        )}
        ListHeaderComponent={
          <>
          {above ? <View style={styles.above}>{above}</View> : null}
          <View style={styles.listHead}>
            {idle ? (
              <Text accessibilityRole="header" style={[styles.listTitle, { color: palette.muted }]}>
                {t('quran.tabSurah', 'Surah')}
              </Text>
            ) : (
              <SegmentedControl
                accessibilityLabel={t('home.tilawahQueue', 'Queue')}
                segments={[
                  { key: 'queue' as const, label: t('home.tilawahQueue', 'Queue') },
                  { key: 'surahs' as const, label: t('quran.tabSurah', 'Surah') },
                ]}
                value={shown}
                onChange={setShown}
              />
            )}
            {status.needsDownload ? (
              <WholeSurahNotice
                reciterId={status.needsDownload.reciterId}
                missingSurah={status.needsDownload.surah}
                reason={status.needsDownload.reason}
              />
            ) : null}
          </View>
          </>
        }
        contentContainerStyle={{ paddingHorizontal: SPACING.sm, paddingBottom: bottom }}
        initialNumToRender={10}
        windowSize={7}
      />
      {/* Where the player goes up with the list, the clock gets a ground of the
          page's colour as the rows come under it. */}
      {above && insets.top > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.bar,
            {
              height: insets.top,
              backgroundColor: palette.bg,
              opacity: scrollY.interpolate({ inputRange: [0, 60], outputRange: [0, 1], extrapolate: 'clamp' }),
            },
          ]}
        />
      ) : null}
    </Animated.View>
  );
});

/** The list, in after the page it belongs to; at once (`skip`) where the player is in it and was on show. */
function FadeIn({ skip, children }: { skip: boolean; children: ReactNode }) {
  const reduceMotion = useReduceMotion();
  const at = useConst(() => new Animated.Value(skip || reduceMotion ? 1 : 0));
  useEffect(() => {
    const run = Animated.timing(at, { toValue: 1, duration: 200, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [at]);
  return <Animated.View style={[styles.listSide, { opacity: at }]}>{children}</Animated.View>;
}

export function TodayTilawah({
  width,
  spot,
  bottom,
  still,
  onBack,
}: {
  width: number;
  spot: ToggleSpot | null;
  /** The tab bar's room at the foot. */
  bottom: number;
  /**
   * The page has finished opening. The list waits for it: a hundred rows made
   * as it opens are a hitch in it, and iOS sizes the blur at a scrolling
   * view's top edge from where the view first stands.
   */
  still: boolean;
  onBack: () => void;
}) {
  const { palette } = useAppPalette();
  const insets = useSafeAreaInsets();
  const wide = width >= TWO_COLUMNS;
  const { dark } = useArtGround();
  const { height } = useWindowSize();
  const room = height / Math.max(1, useFontScale());
  const low = !wide && room < LOW_PAGE;
  const whole = !wide && room < SCROLLS_WHOLE;
  // Minimal's headphones are in the top row, clear of everything: they stay.
  const besideCog = spot != null && spot.y + TILAWAH_TOGGLE / 2 < insets.top + SPACING.md + TOP_ROW + SPACING.sm;
  // The page's are under the cog, on the right in every language (HeroToday), and in Arabic and Urdu the surah's
  // name begins there. Then the button is in the top row, beside the way into the reader.
  const rtl = isRtlLanguage(useTranslation().i18n.language);
  const onName = spot != null && !besideCog && spot.x + TILAWAH_TOGGLE / 2 > width / 2 === rtl;
  const hero = (
    <Player
      byReader={onName && !wide && !low}
      spot={wide || onName || (low && !besideCog) ? null : spot}
      low={low}
      width={width}
      wide={wide}
      onBack={onBack}
    />
  );
  // As the hero's own: only while this page is the one on show.
  const looking = useIsActive();
  return (
    <View
      testID="today-tilawah-view"
      style={[
        styles.page,
        { backgroundColor: palette.bg },
        wide && styles.pageWide,
        wide && width > PAGE_MAX && { paddingHorizontal: (width - PAGE_MAX) / 2 },
        wide && { paddingTop: Math.max(insets.top, SPACING.md), paddingBottom: bottom + SPACING.md },
      ]}>
      {wide || !looking ? null : <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} animated />}
      {whole && still ? null : hero}
      {still ? (
        <FadeIn skip={whole}>
          <Surahs bottom={(wide ? 0 : bottom) + SPACING.lg} above={whole ? hero : null} />
        </FadeIn>
      ) : (
        <View style={styles.listSide} />
      )}
    </View>
  );
}

const TITLE_LINE = 44;

const styles = StyleSheet.create({
  page: { flex: 1 },
  pageWide: { flexDirection: 'row', gap: SPACING.lg, paddingHorizontal: SPACING.lg },
  hero: { overflow: 'hidden' },
  panel: { flex: 1, maxWidth: 520, borderRadius: RADIUS.xl, overflow: 'hidden' },
  controls: { paddingBottom: SPACING.lg },
  topRow: {
    height: TOP_ROW,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
  },
  topIcons: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  reciter: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, flexShrink: 1 },
  reciterName: { fontSize: TYPE.footnote.fontSize, fontWeight: '500', flexShrink: 1 },
  reciterMark: { fontSize: TYPE.footnote.fontSize, lineHeight: 16 },
  title: { minHeight: TITLE_LINE, flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.xl, gap: SPACING.md },
  titleBesideToggle: { paddingEnd: SPACING.xl + TILAWAH_TOGGLE + SPACING.sm },
  titlePress: { flexShrink: 1, flexGrow: 1 },
  surah: { fontSize: TYPE.title2.fontSize, fontWeight: '500' },
  state: { fontSize: TYPE.label.fontSize, marginTop: 1 },
  offers: { paddingHorizontal: SPACING.xl, paddingTop: SPACING.md, gap: SPACING.sm },
  offer: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.full,
  },
  offerLabel: { fontSize: TYPE.callout.fontSize, fontWeight: '600', flexShrink: 1 },
  bars: { paddingHorizontal: SPACING.xl },
  transport: { marginTop: SPACING.xs, marginBottom: SPACING.xs, gap: SPACING.md },
  play: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spot: { position: 'absolute' },
  cogs: { width: COG, height: TILAWAH_TOGGLE, alignItems: 'center', justifyContent: 'center' },
  listSide: { flex: 1 },
  // Out over the list's own sides.
  above: { marginHorizontal: -SPACING.sm },
  bar: { position: 'absolute', top: 0, left: 0, right: 0 },
  listTitle: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  listHead: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, paddingBottom: SPACING.sm, gap: SPACING.md },
  pressed: { opacity: 0.6 },
});

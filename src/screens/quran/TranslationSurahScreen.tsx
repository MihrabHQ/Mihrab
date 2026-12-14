/**
 * The surah read with its translation (or tafsir) under each āyah — a
 * virtualized list, one card per āyah (docs/quran-reader-plan.md,
 * QR-1/2/17/20).
 *
 *   • VIRTUALIZED: Al-Baqarah does not mount 286 cards at once (QR-1).
 *   • Arabic renders word-by-word so recitation can highlight the live
 *     word (QR-17); memorization hide/reveal masks Arabic or translation
 *     per āyah (QR-20).
 *   • Translation text loads asynchronously after first paint (QR-2) — the
 *     1–2 MB edition JSON no longer blocks the navigation transition.
 *
 * This and the muṣḥaf were one screen until 2 September, switching on
 * `isMushaf` in a shared header effect, content style and render. They
 * share a route and a toggle; `QuranSurahScreen` is the route now, and this
 * is the translation reader on its own.
 */
import { NO_TEXT_SELECTION } from '../../quran/noTextSelection';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { ChoiceSheet } from '../../components/ui/ChoiceSheet';
import { HIFZ_COLOR, dayOf, hifzInk, portionSpan } from '../../quran/hifz';
import { ayahIndexOf } from '../../quran/ayahIndex';
import { hifzAyahsName, hifzElsewhereInSurah, hifzSurahName } from '../../quran/hifzLabels';
import { useRenderClock } from '../../hooks/useRenderClock';
import { reciteAll, suggestedGrade, useHifzGradeChoices } from './HifzEntry';
import { appReciteSession } from '../../quran/recite/nativeEngine';
import {
  ReciteFirstSheet,
  ReciteMicButton,
  ReciteNoticeButton,
  useReciteLine,
  useReviewRecite,
} from '../../quran/recite/useReviewRecite';
import {
  ReciteAyahsBar,
  ReciteFollowChip,
  ReciteHeaderButton,
  tapAyahsReciteAt,
  reciteWordStyle,
  useAyahsRecite,
} from '../../quran/recite/ayahsRecite';
import { MemoriseBar, useMemorise } from '../../quran/recite/memorise';
import {
  addRunSitting,
  joinSittings,
  keepUnconfirmed,
  runSittings,
  takeRunSittings,
} from '../../quran/recite/hifzSittings';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useWindowSize } from '../../responsive/windowSize';
import { useTranslation } from 'react-i18next';
import { useHeaderHeight } from '@react-navigation/elements';
import { TilawahIcon } from '../../quran/audio/PlaybackIcons';
import { QuranBookIcon } from '../../theme/icons';
import {
  QuranDownloadStripView,
  useQuranDownloadRun,
} from '../../quran/QuranDownloadStrip';
import { stripShowsRun } from '../../quran/quranDownloadManager';
import { desktopSize } from '../../responsive/desktop';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppPalette } from '../../hooks/useAppPalette';
import { loadSurah, type SurahIndex } from '../../quran/quran';
import { findTranslationEdition, getSurahTranslation } from '../../quran/translations';
import { TransliterationLine } from '../../quran/TransliterationLine';
import { foreignText, ownSideAlign } from '../../i18n/foreignText';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { useVerticalBarInsets } from '../../native/VerticalBar';
import { resolveTransliteration, useSurahTransliteration } from '../../quran/transliteration';
import { useActiveEdition } from '../../quran/useActiveEdition';
import { loadTafsirPassage, resolveTafsirEdition } from '../../quran/tafsir';
import {
  CompanionTextSheet,
  useCompanionChoice,
} from '../../quran/CompanionTextControls';
import { useKeepAwake } from '../../quran/keepAwakeLock';
import { SessionDot, useSessionColor } from '../../quran/SessionDot';
import {
  useOverlayDismissGuard,
  useSettledMeasure,
} from '../../quran/mushafReaderCore';
import { findPageForAyah } from '../../quran/pages';
import { surahName } from '../../quran/surahName';
import {
  useQuranState,
  setQuranPrefs,
  BOOKMARK_COLORS,
  KHATMAH_COLOR,
  READING_COLOR,
} from '../../quran/quranState';
import { activeKhatmah } from '../../quran/khatmahProgress';
import {
  drawnReadingPosition,
  findBookmark,
  isStarred,
  recordReading,
} from '../../quran/readerMarks';
import { usePlaybackStatus } from '../../quran/audio/playback';
import { useActiveWordIndex } from '../../quran/audio/useWordTiming';
import { countedWordIndices } from '../../quran/audio/countedWords';
import { RangePickBanner } from '../../quran/audio/RangePickBanner';
import { AyahActionSheet } from '../../quran/mushaf/AyahActionSheet';
import { MiniPlayer } from '../../quran/audio/MiniPlayer';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import type { RootStackParamList } from '../../navigation/types';
import { cardEdgeStyle } from '../../theme/chrome';
import { TYPE, arabicTextStyle } from '../../theme/typography';
import { READING_BASE } from '../../theme/readingText';
import { useReadingText } from '../../hooks/useReadingText';
import { TextSizeStepper } from '../../components/ui';
import { TabBackButton } from '../../navigation/TabBackButton';
import { RADIUS, SPACING } from '../../theme/tokens';
import { resolveRiwayah, riwayahById, riwayahTextFontFamily } from '../../quran/riwayat';
import { useRiwayahAvailability } from '../../quran/riwayahData';
import { riwayahRows, type RiwayahRow } from '../../quran/riwayahRows';
import { riwayahLabel } from '../../quran/quranDownloadManager';
import { tajweedColoursShown } from '../../quran/tajweed/tajweedSupport';
import { TajweedAyahGlyphs } from '../../quran/tajweed/TajweedAyahGlyphs';
import { AyahWordBlocks } from '../../quran/wordStudy/AyahWordBlocks';
import { useWordStudy } from '../../quran/wordStudy/useWordStudy';
import { wordStudySurah } from '../../quran/wordStudy/wordStudyStore';
import { queueQuranDownload } from '../../quran/quranDownloadManager';
import { IS_WEB_APP } from '../../config/webApp';
import {
  loadWarshSurah,
  shapedRuns,
  warshAyahWords,
  type WarshTajweedWord,
} from '../../quran/tajweed/warshTajweed';
import { tajweedInk } from '../../quran/tajweed/rules';
import { solidColor } from '../../theme/appPalette';
import { useKeepLatest } from '../../hooks/useLatest';
import { useConst } from '../../hooks/useConst';

/** The page font's size for a coloured āyah, dp — the āyah sheet's. */
const AYAH_GLYPH_SIZE = 30;
/** How far Amiri Quran's ink can run under its last line, dp (`ayahArabic`). */
const ARABIC_INK_BELOW = 14;

/** The list's `initialNumToRender`. */
const LIST_FIRST_ROWS = 8;
/**
 * How many earlier rows a landing's window grows by. No more than the list
 * always draws (`LIST_FIRST_ROWS`): its first rows are drawn whatever its
 * window, so a chunk that size is on screen at its real height in the commit
 * that adds it. A larger one (it was 40) is added as a spacer of GUESSED
 * height, and the page drifts as the guess is replaced — the first pull
 * above 2:282 jumped to 2:273.
 */
const LEAD_CHUNK = LIST_FIRST_ROWS;

type AyahRow = {
  ayah: number; // 1-based
  arabic: string;
};

/** Room the review bar takes at the foot of the list (#121). */
const REVIEW_BAR_ROOM = 136;
/** Room under the list for the listening bar (ayahsRecite.tsx). */
const RECITE_BAR_ROOM = 72;
/** A scroll this soon after the list followed a recitation is that follow, not a hand. */
const FOLLOW_SCROLL_MS = 1200;

type Props = {
  surah: SurahIndex;
  surahNumber: number;
  /** Scroll to this āyah on open (deep links from bookmarks and search). */
  scrollToAyah?: number;
  /** Open this āyah's sheet on its Tafsir tab (#154); `onTafsirShown` once it is. */
  tafsirAyah?: number;
  onTafsirShown?: () => void;
  /** Switch to the muṣḥaf. */
  /** Given the āyah at the top of the list, so the muṣḥaf opens on its page. */
  onToggleMode: (topAyah?: number | null) => void;
  /**
   * Reciting a hifz portion from memory (#121): these ayahs of this surah
   * are hidden — Arabic and companion text both — until each is tapped
   * to check it, and a bar at the foot asks how it went when the reader
   * is done. The grade is recorded on the portion and the reader goes
   * back to where it came from.
   */
  hifzReview?: {
    id: string;
    /** Every portion of this sitting (they follow on within the surah); `id` alone when absent. */
    ids?: string[];
    /** The run's portions after this surah: where "Done" goes on to. */
    rest?: string[];
    from: number;
    to: number;
    practice?: boolean;
    /** The whole day by ear: opens hidden and listening (§4.1.4). */
    day?: boolean;
    /** Ayahs of this surah the last sitting missed: marked in the read-over. */
    missed?: number[];
  };
};

const VIEWABILITY = { itemVisiblePercentThreshold: 60 };

export function TranslationSurahScreen({
  surah,
  surahNumber,
  scrollToAyah,
  tafsirAyah,
  onTafsirShown,
  onToggleMode,
  hifzReview,
}: Props) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — resolveRiwayah() (pageCache); riwayahTextFontFamily() (fontCache); hifzSurahName() (i18n.language  [src/i18n/index.ts); findPageForAyah() (pageCache)
  // (tools/compiler-impure.js; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t, i18n } = useTranslation();
  const isArabic = i18n.language === 'ar';
  const { palette, isDark } = useAppPalette();
  const readingText = useReadingText();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  /** Whatever the app is downloading — drawn as the strip, see below. */
  const download = useQuranDownloadRun();
  const { settings } = usePrayerSettings();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const quran = useQuranState();
  // Hifz labels ("Tomorrow"): the day as rendered, kept current (hooks/useRenderClock.ts).
  const renderClock = useRenderClock();
  // Whose visit this is, in that trail's own ink — the khatmah excluded
  // here, because it is not credited from this reader (see `SessionDot`).
  const sessionColor = useSessionColor('translation');
  // The screen stays lit here for the same reason it does in the muṣḥaf
  // reader and Tilāwah, and it is this screen people most often read
  // ALONG WITH the recitation — following the verses while the audio
  // plays is exactly when nobody is touching the screen (issue #52).
  // It went to the other two and not this one, which read as the setting
  // simply not working. One counted lock, three holders; see
  // keepAwakeLock.ts on why the count matters when two are mounted.
  useKeepAwake(quran.prefs.readerKeepAwake);
  const playback = usePlaybackStatus();
  // Header closures read playback via a ref so the nav header doesn't
  // rebuild on every ayah change.
  const playbackRef = useRef(playback);
  useKeepLatest(playbackRef, playback);
  const activeWord = useActiveWordIndex();
  // The window's settled size, so the header row is rebuilt after a Mac
  // resize instead of answering the mouse where it used to be.
  const win = useWindowSize();
  const headerW = useSettledMeasure(Math.round(win.width));
  const headerH = useSettledMeasure(Math.round(win.height));
  const edition = useActiveEdition();
  // Each line against its own edge in either layout: the Arabic on the
  // right, a Latin translation on the left (foreignText.ts).
  const columnPad = useVerticalBarInsets();
  const layoutRtl = useLayoutRtl();
  const arabicAlign = ownSideAlign(true, layoutRtl);
  const translationSide = foreignText(findTranslationEdition(edition)?.rtl ? 'ar' : 'en', i18n.language);
  // Current companion choice caption (mode + edition) for the header row.
  const companionChoice = useCompanionChoice();

  // ── Async data: Arabic + translation (QR-2) ─────────────────────────
  const [rows, setRows] = useState<AyahRow[] | null>(null);
  const [translations, setTranslations] = useState<string[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    void loadSurah(surahNumber).then(loaded => {
      if (cancelled || !loaded) return;
      setRows(
        loaded.arabic.map((arabic, i) => ({ ayah: i + 1, arabic })),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [surahNumber]);

  /**
   * THE READER'S OWN RIWAYAH, WHILE REVISING (#138).
   *
   * Reciting from memory is reciting in the riwayah one memorised: a Warsh
   * reader checked against the Ḥafṣ wording was checked against the wrong
   * text (مَلِكِ for مَالِكِ, and every hamza and imāla). So under a review
   * each row carries the riwayah's ayah(s) for that Ḥafṣ ayah — placed by
   * the Ḥafṣ ayahs it is recited in, never by its number (`riwayahRows`) —
   * in the riwayah's font, and with Warsh's tajwīd colours when they are
   * on. Only under a review: the reading view is the Ḥafṣ text its
   * translation, recitations and word timing are cut to.
   */
  useRiwayahAvailability();
  const shownRiwayah = resolveRiwayah(quran.prefs.riwayah);
  const rowCount = rows?.length ?? 0;
  const reviewing = hifzReview != null;
  const ownRows = useMemo<RiwayahRow[] | null>(
    () => (reviewing && rowCount > 0 ? riwayahRows(shownRiwayah, surahNumber, rowCount) : null),
    [reviewing, rowCount, shownRiwayah, surahNumber],
  );
  const ownFont = ownRows ? riwayahTextFontFamily(shownRiwayah) : null;
  // Ḥafṣ's colours are in its page fonts (a `glyph` riwayah); Warsh's are
  // spans over its own text, below.
  const hafsColours =
    riwayahById(shownRiwayah).render === 'glyph' &&
    tajweedColoursShown(shownRiwayah, quran.prefs.tajweedColours);
  const warshColours =
    ownRows != null &&
    shownRiwayah === 'warsh' &&
    tajweedColoursShown(shownRiwayah, quran.prefs.tajweedColours);
  const [warshData, setWarshData] = useState<Awaited<ReturnType<typeof loadWarshSurah>>>(null);
  useEffect(() => {
    if (!warshColours) {
      setWarshData(null);
      return;
    }
    let alive = true;
    void loadWarshSurah(surahNumber).then(data => {
      if (alive) setWarshData(data);
    });
    return () => {
      alive = false;
    };
  }, [warshColours, surahNumber]);

  useEffect(() => {
    let cancelled = false;
    setTranslations(null);
    // Defer the (potentially first-time) 1–2 MB edition read until after
    // the transition/paint. The timeout stays now that the read is off
    // the bundle and onto the disk: it is what keeps the first frame of
    // the screen from waiting on it at all.
    const timer = setTimeout(() => {
      if (cancelled) return;
      getSurahTranslation(edition, surahNumber)
        .then(texts => {
          if (!cancelled) setTranslations(texts);
        })
        .catch(() => {
          if (!cancelled) setTranslations([]);
        });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [edition, surahNumber]);

  // The ayahs in Latin letters, for a reader who asked (`transliteration.ts`).
  // Under the bundled Arabic only, which is Ḥafṣ: a row in the reader's own
  // riwayah (`ownRows`) goes without, since it is not what the line spells.
  const transliterations = useSurahTransliteration(
    quran.prefs.transliteration === true,
    resolveTransliteration(quran.prefs.transliterationStyle, settings.language),
    surahNumber,
  );

  // ── Selection / sheets ──────────────────────────────────────────────
  const [selectedAyah, setSelectedAyah] = useState<number | null>(null);
  /** The word a block was tapped on: the sheet opens on it (word study). */
  const [selectedWord, setSelectedWord] = useState<number | undefined>(undefined);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [sheetScrollAudio, setSheetScrollAudio] = useState(false);
  const [editionPickerVisible, setEditionPickerVisible] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  /**
   * A review opens OPEN. The portion is on screen to be read over first —
   * someone sent here from "revise today" expects the surah, not a wall of
   * hidden ayahs — and it is hidden when the reader says they are ready
   * ("Hide and recite"). Until then nothing is masked and nothing counted.
   */
  const [reciting, setReciting] = useState(false);
  // Āyah by āyah (§4.2): listening from the header, outside a review, in Ḥafṣ.
  const recite = useAyahsRecite(surahNumber);
  const reciteOn = recite.available && !hifzReview && shownRiwayah === 'hafs';
  const { active: reciteActive, start: reciteStart, stop: reciteStop } = recite;
  /** Memorising, by ear (§4.3): from the āyah sheet; its own bar. */
  const memorise = useMemorise(surahNumber);
  /**
   * WORD BY WORD (docs/quran-word-study-plan.md §5.4): Ḥafṣ in the page
   * fonts, not in the browser. The switch is the reader's; whether an āyah
   * is drawn as blocks also depends on the set being here (each row asks)
   * and on the āyah not being hidden or under review.
   */
  const wordStudyOffered =
    !IS_WEB_APP && shownRiwayah === 'hafs' && riwayahById(shownRiwayah).render === 'glyph';
  const wordByWord = wordStudyOffered && quran.prefs.wordByWord;
  const studyLine: 'meaning' | 'root' =
    quran.prefs.wordByWordLine === 'auto' ? (isArabic ? 'root' : 'meaning') : quran.prefs.wordByWordLine;
  // Whether the set is here, for the switch: the first āyah's answer stands for the surah.
  const studyHere = useWordStudy(surahNumber, 1).state === 'ready';
  const [wordByWordAsk, setWordByWordAsk] = useState(false);
  // The surah's index read once, up front: the rows then draw their
  // blocks on their first frame instead of growing into them.
  useEffect(() => {
    if (wordByWord) void wordStudySurah(surahNumber);
  }, [wordByWord, surahNumber]);
  const captionStyle = readingText.style({ fontSize: TYPE.caption.fontSize, lineHeight: TYPE.caption.lineHeight });
  const openWord = useCallback((ayah: number, position: number) => {
    setSelectedAyah(ayah);
    setSelectedWord(position);
    setSheetScrollAudio(false);
    setSheetVisible(true);
  }, []);
  /**
   * How each checked ayah went, as the reader marks it on its card (#138),
   * for this sitting only. The portion's grade is still the one choice at
   * Done — the schedule is per portion, not per ayah (`hifz.ts`) — but the
   * marks are what it is chosen from, and the missed ayahs can be hidden
   * again and recited once more before it is.
   */
  const [marks, setMarks] = useState<ReadonlyMap<number, 'missed' | 'knew'>>(new Map());
  /** Āyahs the reader marked by hand this sitting: listening never changes these. */
  const [handMarked, setHandMarked] = useState<ReadonlySet<number>>(new Set());
  /**
   * Leaving a run before its sheet keeps what was heard as today's
   * unconfirmed recitation: the Hifz page asks for its grade. Read at
   * unmount, so kept in a ref the render does not read.
   */
  const sittingSettled = useRef(false);
  /** Settled: graded, or carried on to the run's next surah — nothing to keep on leaving. */
  const settleSitting = () => {
    sittingSettled.current = true;
  };
  /** The review's grade sheet, open once the reader says they are done. */
  const [reviewGrading, setReviewGrading] = useState(false);
  /**
   * After a sitting: on to the run's next surah, if it has one — the same
   * screen in place of this one, so a juz' is one sitting and Back still
   * leads out — and otherwise back where the reader came from.
   */
  const afterSitting = () => {
    const rest = hifzReview?.rest ?? [];
    const next = rest.length > 0 ? quran.hifz?.portions.find(p => p.id === rest[0]) : undefined;
    if (next) {
      const span = portionSpan(next);
      navigation.replace('QuranSurah', {
        surahNumber: span.surah,
        scrollToAyah: span.from,
        hifzReview: next.id,
        ...(rest.length > 1 ? { hifzReviewIds: rest } : {}),
        ...(hifzReview?.practice ? { hifzPractice: true } : {}),
        ...(hifzReview?.day ? { hifzDay: true } : {}),
      });
      return;
    }
    if (navigation.canGoBack()) navigation.goBack();
  };
  const marksMissed = [...marks].filter(([, m]) => m === 'missed').length;
  const reviewChoices = useHifzGradeChoices(
    grade => {
      if (hifzReview) {
        // What the sitting marked, as the schedule keeps it; nothing when
        // it marked no ayah either way.
        const missedNow =
          marks.size > 0
            ? [...marks].filter(([, m]) => m === 'missed').map(([a]) => ayahIndexOf(surahNumber, a))
            : undefined;
        // The run's earlier surahs, heard to their ends, are graded with this one.
        const earlier = takeRunSittings();
        if (earlier.length > 0) {
          const all = joinSittings([
            ...earlier,
            { ids: hifzReview.ids ?? [hifzReview.id], missed: missedNow ?? [], checked: marks.size },
          ]);
          reciteAll(all.ids, grade, all.missed);
        } else {
          reciteAll(hifzReview.ids ?? [hifzReview.id], grade, missedNow);
        }
      }
      settleSitting();
      setReviewGrading(false);
      afterSitting();
    },
    hifzReview ? quran.hifz?.portions.find(p => p.id === hifzReview.id) : null,
    suggestedGrade(
      marksMissed + runSittings().reduce((n, r) => n + r.missed.length, 0),
      marks.size + runSittings().reduce((n, r) => n + r.checked, 0),
    ),
  );

  useEffect(() => {
    // Reset per-surah reveal state when hide mode or surah changes.
    setRevealed(new Set());
    setMarks(new Map());
    setHandMarked(new Set());
  }, [quran.prefs.hideMode, surahNumber, hifzReview?.id]);
  useEffect(() => {
    // The whole day by ear opens each surah already hidden and listening.
    setReciting(hifzReview?.day === true);
  }, [surahNumber, hifzReview?.id, hifzReview?.day]);

  const toggleMushaf = useCallback(() => {
    // The toggle swaps the ENTIRE screen (translation list ⇄ mushaf
    // reader), which would take any open <Modal> down with it while it is
    // still presented — an orphaned activity-window dialog that eats every
    // touch app-wide. Close the sheets first, then switch.
    setSheetVisible(false);
    setEditionPickerVisible(false);
    onToggleMode(topAyahRef.current);
  }, [onToggleMode]);

  // ── Header ──────────────────────────────────────────────────────────
  // As a string the header can be given (appPalette.ts, `solidColor`).
  const headerBg = solidColor(palette, 'bg');
  useEffect(() => {
    navigation.setOptions({
      headerShown: true,
      // Only the muṣḥaf rotates; everything else in the app stays portrait.
      orientation: 'portrait',
      // The navigator pads every screen's content by the bottom safe area
      // in the theme background (RootNavigator `contentStyle`); this list
      // is drawn on that background, so the pad is right here.
      contentStyle: { paddingBottom: insets.bottom, backgroundColor: palette.bg },
      // THE APP'S CHROME, NOT THE PAGE'S. This screen and the muṣḥaf share
      // one route and swap on the toggle, and `setOptions` accumulates:
      // the muṣḥaf paints the header in its paper/sepia/night tone, and
      // without these the translation reader inherited that tint over its
      // own app-coloured list — a sepia bar on a dark page. The muṣḥaf
      // tone is the muṣḥaf's; this reader is the app.
      ...(Platform.OS === 'ios'
        ? { headerBlurEffect: (palette.isDark ? 'dark' : 'light') as 'dark' | 'light' }
        : // Back in the flow: the muṣḥaf floats its Android header over the
          // page (see MushafSurahScreen); this list wants it above.
          { headerTransparent: false, headerStyle: { backgroundColor: headerBg } }),
      headerTintColor: palette.textSolid,
      // writingDirection is a valid TextStyle prop that react-navigation's
      // narrower title-style type omits — the same cast RootNavigator makes.
      headerTitleStyle: {
        color: palette.text,
        writingDirection: isArabic ? 'rtl' : 'ltr',
      } as any,
      headerLargeTitleStyle: {
        color: palette.text,
        writingDirection: isArabic ? 'rtl' : 'ltr',
      } as any,
      // The NAME follows the app language.
      title: surahName(surah, i18n.language),
      /**
       * A PULSING DOT BESIDE THE NAME while something is keeping this
       * reading — the same signal the muṣḥaf's header carries, in the
       * same colours (#54).
       *
       * This is the reader people use WITH the recitation playing, so it
       * is the one where nothing gets touched for twenty minutes and the
       * one where "is this being recorded" is least answerable from the
       * screen. `useSessionColor('translation')` leaves the khatmah out:
       * a plan is credited from muṣḥaf page turns and nowhere else, so a
       * cyan dot here would claim a recording that is not happening.
       *
       * Only set when there IS a colour, so a plain reading keeps the
       * platform's own title exactly as it was.
       */
      ...(sessionColor
        ? {
            headerTitle: () => (
              <View style={styles.headerTitleRow}>
                <SessionDot color={sessionColor} size={8} />
                <Text
                  numberOfLines={1}
                  style={{
                    color: palette.textSolid,
                    fontSize: TYPE.headline.fontSize,
                    fontWeight: '400',
                    writingDirection: isArabic ? 'rtl' : 'ltr',
                  }}>
                  {surahName(surah, i18n.language)}
                </Text>
              </View>
            ),
          }
        : {}),
      /**
       * THE SIZE CONTROL LIVES IN THE BAR, NOT IN THE SURAH'S HEADER.
       *
       * It used to sit under the surah's name, which is the first thing in
       * the list — so a reader forty ayahs into al-Baqarah who wanted the
       * translation a size larger had to scroll all the way back to the
       * top of the surah to reach it, change it, and scroll back down to
       * where they were reading. The one control whose whole purpose is
       * "this text is hard to read" was the one you had to read your way
       * back to.
       *
       * In the bar it is in reach from anywhere in the surah, which is
       * where a reader actually is when the thought occurs.
       *
       * ── WHY IT REPLACES THE SYSTEM BACK BUTTON ────────────────────────
       *
       * A native stack draws its own back control, and `headerLeft` takes
       * that slot rather than sharing it — so putting anything beside the
       * arrow means drawing the arrow. `TabBackButton` is the app's own,
       * already matched to the navigator's glyph and inset for exactly
       * this reason (a tab's header has no back control either), and it
       * takes an `onPress`, so here it pops instead of going to Today.
       * The swipe-back gesture and Android's hardware back are untouched:
       * neither goes through this button.
       *
       * Only when there IS somewhere to go back to. A deep link from a
       * widget opens this screen with nothing beneath it, and the system
       * would draw no arrow there — so neither does this.
       */
      headerLeft: () => (
        <View
          // Keyed on the settled window size for the same reason the right
          // side is — see the note there.
          key={`size-${headerW}x${headerH}`}
          style={[
            headerSide.row,
            // The arrow carries the navigator's own leading inset; without
            // it the pill would sit flush against the edge of the screen.
            navigation.canGoBack() ? null : headerSide.padStart,
          ]}>
          {navigation.canGoBack() ? (
            <TabBackButton
              onPress={() => navigation.goBack()}
              // The toolbar under it is the platform's, and it places this
              // slot by the device's direction rather than the app's — so
              // in Arabic the arrow is still on the left, and still points
              // there. See the note on `BackArrow`.
              inNativeHeader
            />
          ) : null}
          <TextSizeStepper />
        </View>
      ),
      headerRight: () => (
        // Wider gaps on the Mac: these are pointer targets on a desktop,
        // not thumb targets on a tablet, and Catalyst has already scaled
        // the whole row down (responsive/desktop.ts).
        <View
          // Keyed on the settled window size, and the size is in this
          // effect's inputs — a native header subview that RN laid out for
          // one window width answers the mouse at that width for ever. See
          // the long note in MushafSurahScreen; this row is the same row.
          key={`chips-${headerW}x${headerH}`}
          style={{
            flexDirection: 'row',
            gap: desktopSize(14),
            alignItems: 'center',
          }}>
          {reciteOn ? (
            <ReciteHeaderButton
              active={reciteActive}
              size={desktopSize(22)}
              onPress={() => (reciteActive ? reciteStop() : void reciteStart(topAyahRef.current ?? 1))}
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('quran.playbackSettings', 'Recitation')}
            onPress={() => {
              // Unified sheet (v2.7.28): open the ayah panel scrolled to
              // the recitation controls — everything lives in one place.
              const active = playbackRef.current.active;
              setSelectedAyah(
                active?.surah === surahNumber ? active.ayah : 1,
              );
              setSheetScrollAudio(true);
              setSheetVisible(true);
            }}
            hitSlop={10}
            style={{ paddingHorizontal: SPACING.xs }}>
            {/* THE MARK ALONE, AS THE MUṢḤAF'S HEADER ALREADY DRAWS IT.
                This carried the word "Audio" beside the note and the
                toggle carried "Mushaf" — two labels in the header of a
                reader, which is the same pair the muṣḥaf dropped to icons
                and for the same reason: they are the player's own marks
                and are known by the time anyone looks for them here.
                It matters more now than it did there. This bar also holds
                the size control, and at 1.5× system text the two words
                left the sūrah's name as "Al-…" — the one thing the bar is
                for. The words live on in the accessibility labels, where
                a screen reader still says them in full. */}
            <TilawahIcon
              color={String(palette.accentSolid)}
              size={desktopSize(22)}
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('quran.switchToMushaf', 'Switch to mushaf view')}
            onPress={toggleMushaf}
            hitSlop={10}
            style={{ paddingHorizontal: SPACING.xs }}>
            {/* The open muṣḥaf, which is where this goes — the mirror of
                the muṣḥaf reader's own toggle, which draws the
                translation's mark to come back here. */}
            <QuranBookIcon
              color={String(palette.accentSolid)}
              size={desktopSize(22)}
            />
          </Pressable>
        </View>
      ),
    });
  }, [
    navigation,
    surah,
    i18n.language,
    surahNumber,
    isArabic,
    sessionColor,
    palette.accentSolid,
    headerBg,
    palette.bg,
    palette.text,
    palette.textSolid,
    palette.isDark,
    insets.bottom,
    t,
    toggleMushaf,
    reciteOn,
    reciteActive,
    reciteStart,
    reciteStop,
    headerW,
    headerH,
  ]);

  // Translation mode owns its own two <Modal>s (ayah sheet + companion-text
  // sheet). Same rule as the reader's: they must be dismissed before the
  // screen is popped, never with it — see `useOverlayDismissGuard`.
  const closeSheets = useCallback(() => {
    setSheetVisible(false);
    setEditionPickerVisible(false);
  }, []);
  useOverlayDismissGuard(sheetVisible || editionPickerVisible, closeSheets);

  // ── Landing on an ayah — issue #41, and the walk that fix left behind ─
  //
  // "Continue" opened the surah and left the reader at the top for any
  // ayah past the first screen. The first fix reached for
  // `initialScrollIndex`, found that it is honoured at mount only — and
  // the rows arrive AFTER the list has mounted, so it was always
  // undefined when it mattered — and fell back to asking `scrollToIndex`
  // again each time the list reported it had not measured that far.
  //
  // That walk is what this replaces. With dynamic row heights each round
  // mounted another batch, measured it, scrolled to the end of what was
  // measured and asked again, up to fourteen times — while the arriving
  // translations grew every row and set the whole thing going once more,
  // for four seconds. Deep in al-Baqarah it did not merely stutter:
  // opening at ayah 250 on an emulator moved the list at every sample for
  // three seconds and finished on BLANK SPACE, scrolled to an offset
  // computed from half-measured frames with no rows rendered there.
  //
  // `initialScrollIndex` looks like the answer and is not, for a reason
  // worth writing down so nobody spends the afternoon on it twice. It is
  // honoured at mount only — so the list has to wait for the rows, which
  // is fixable — but it also tells VirtualizedList to render its first
  // batch AT that index and never mount the rows above it, and without
  // `getItemLayout` there is nothing to give those unmounted rows a
  // height. The leading space collapses to nothing. Measured: the reader
  // lands on ayah 250 correctly and then cannot scroll back to 249,
  // because as far as the list is concerned 249 occupies no space and the
  // surah header is directly above. Trading a slow landing for 249
  // unreachable ayahs is not a fix.
  //
  // So the landing is not a scroll at all. The list is handed a WINDOW of
  // the surah that BEGINS at the ayah asked for, and opens at its top —
  // which is the ayah, with no scrolling, no measuring and no retries.
  // Reading backwards prepends the rows above a chunk at a time
  // (`reachForEarlier`), and `maintainVisibleContentPosition` keeps the
  // page still while they arrive, so scrolling up costs what scrolling
  // down costs. Nothing is ever unreachable and nothing is ever walked.
  //
  // The marker is still not written until the READER scrolls. Not "until
  // the ayah is on screen": a bookmark or a search result lands here too,
  // and a landing is a jump, which moves nothing (see `recordReading`).
  // Reading does.
  const listRef = useRef<FlatList<AyahRow>>(null);
  /** The āyah at the top of the screen: where listening starts from. */
  const topAyahRef = useRef<number | null>(null);
  /** When the reader last moved the list by hand: following gives way for a while. */
  const handMovedAt = useRef(0);
  /** The hand moved the list while a recitation is followed: the chip's state. */
  const [handAway, setHandAway] = useState(false);
  /** The absolute row index the reader asked for, or undefined for the top. */
  const landingIndex =
    rows && scrollToAyah && scrollToAyah > 1 && scrollToAyah <= rows.length
      ? scrollToAyah - 1
      : undefined;
  /**
   * THE AYAH OF THE DAY, WITH ITS TAFSIR (#154): the ayah opened in its
   * sheet on the Tafsir tab once the surah's rows are in — the tab the
   * sheet keeps as the reader's pick, as if they had tapped it. Once: the
   * screen clears the request when told.
   */
  useEffect(() => {
    if (tafsirAyah == null || !rows) return;
    if (Number.isInteger(tafsirAyah) && tafsirAyah >= 1 && tafsirAyah <= rows.length) {
      setQuranPrefs({ ayahSheetPanel: 'tafsir' });
      setSelectedAyah(tafsirAyah);
      setSelectedWord(undefined);
      setSheetScrollAudio(false);
      setSheetVisible(true);
    }
    onTafsirShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tafsirAyah, rows != null]);
  /** The ayah asked for has been seen. */
  const landed = useRef(landingIndex == null);
  /** Same value, for the callbacks that are built once. */
  const landingIndexRef = useRef<number | undefined>(landingIndex);
  useKeepLatest(landingIndexRef, landingIndex);
  /**
   * The reader has taken the list. Set by a drag, or by any scroll once
   * the landing's settle window has closed — a wheel on a Mac begins no
   * drag. From here on the rows the reader passes are theirs to record.
   */
  const readerScrolled = useRef(false);
  /**
   * How long a scroll still counts as the landing rather than as reading.
   *
   * Two things move the list on their own: the single automatic scroll
   * VirtualizedList performs once its content has laid out, and the
   * translations arriving and growing the rows. Neither is somebody
   * reading. Short, because there is no longer a walk to wait out — it
   * used to be four seconds, which is how long the walk took.
   */
  const landingUntil = useRef(0);
  const LANDING_SETTLE_MS = 1500;
  const MOUNT_SETTLE_MS = 600;

  /**
   * How many rows above the landing have been prepended so far, and how
   * many to add each time the reader reaches the top of the window.
   *
   * Zero at a landing: the window begins AT the ayah, so it is on screen
   * in the list's first batch without anything being scrolled. A surah
   * opened normally has no landing and no window — `windowStart` is 0 and
   * this is the whole surah, exactly as before.
   */
  const [leadRows, setLeadRows] = useState(0);
  const windowStart =
    landingIndex == null ? 0 : Math.max(0, landingIndex - leadRows);
  const windowed = useMemo(
    () => (rows == null ? null : windowStart > 0 ? rows.slice(windowStart) : rows),
    [rows, windowStart],
  );
  const readEarlier = useCallback(() => {
    if (windowStart > 0) setLeadRows(n => n + LEAD_CHUNK);
  }, [windowStart]);

  /**
   * The rows above arrive when the READER goes up for them, never by
   * themselves.
   *
   * They used to come through the list's `onStartReached`, and a list
   * opened at a landing is at its own top: the first chunk arrived the
   * moment the list had laid out, forty rows the list had never measured,
   * and nothing held the page. Al-Baqarah opened at 282 showed 242 on
   * Android — exactly one chunk short — and on iOS a blank stretch above
   * 275, the offset moved by forty guessed heights. So: only once the
   * reader has taken the list, and only on their way up — a scroll that
   * moved toward the top and is within reach of it, or a drag let go at the
   * very top (a pull there moves nothing to scroll by). Once per window:
   * the next chunk waits for the window to have grown.
   */
  const lastOffset = useRef(0);
  const earlierAskedAt = useRef(-1);
  const START_REACH = 0.6;
  const reachForEarlier = useCallback(
    (offset: number, viewport: number, movedUp: boolean) => {
      if (!readerScrolled.current || windowStart <= 0 || !movedUp) return;
      if (offset > viewport * START_REACH) return;
      if (earlierAskedAt.current === windowStart) return;
      earlierAskedAt.current = windowStart;
      readEarlier();
    },
    [windowStart, readEarlier],
  );

  useEffect(() => {
    readerScrolled.current = false;
    landed.current = landingIndex == null;
    setLeadRows(0);
    lastOffset.current = 0;
    earlierAskedAt.current = -1;
    landingUntil.current =
      Date.now() + (landingIndex == null ? MOUNT_SETTLE_MS : LANDING_SETTLE_MS);
  }, [rows, landingIndex]);
  /**
   * The list has moved from where the landing put it.
   *
   * `byHand` is a drag. The other caller is the first scroll event after the
   * landing, and that one is as likely the list following a recitation as a
   * finger: counted as the hand, it put up "Following āyah 1" over a list
   * that WAS following, and held the follow off for the five seconds a hand
   * is given.
   */
  const takeOver = useCallback((byHand: boolean) => {
    readerScrolled.current = true;
    if (byHand) {
      handMovedAt.current = Date.now();
      setHandAway(true);
    }
    // Wherever the landing put them, the reader has taken over.
    landed.current = true;
  }, []);
  const onDragBegin = useCallback(() => takeOver(true), [takeOver]);
  /** When the list last scrolled itself to the āyah being recited. */
  const followScrolledAt = useRef(0);
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offset = e.nativeEvent.contentOffset.y;
      const movedUp = offset < lastOffset.current - 1;
      lastOffset.current = offset;
      if (!readerScrolled.current) {
        if (Date.now() <= landingUntil.current) return;
        // …unless it is the list following a recitation (a wheel on a Mac
        // begins no drag, so a scroll with no follow behind it is the hand).
        takeOver(Date.now() - followScrolledAt.current > FOLLOW_SCROLL_MS);
      }
      reachForEarlier(offset, e.nativeEvent.layoutMeasurement.height, movedUp);
    },
    [takeOver, reachForEarlier],
  );
  const onScrollEndDrag = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offset = e.nativeEvent.contentOffset.y;
      // Let go at the very top: they pulled for what is above.
      if (offset <= 1) reachForEarlier(offset, e.nativeEvent.layoutMeasurement.height, true);
    },
    [reachForEarlier],
  );

  // ── Last-read for translation mode (QR-10) ──────────────────────────
  // Made once: the list refuses a handler that changes under it.
  const onViewableItemsChanged = useConst(
    () => (info: { viewableItems: Array<{ item: unknown; isViewable: boolean }> }) => {
      const visible = info.viewableItems.filter(v => v.isViewable);
      const first = visible[0];
      if (!first) return;
      const top = (first.item as AyahRow)?.ayah;
      if (typeof top === 'number') topAyahRef.current = top;
      if (!landed.current) {
        // Still on the way to the ayah asked for: this is the list passing
        // rows on the way there, not the reader reading them.
        const target = landingIndexRef.current;
        if (
          target != null &&
          visible.some(v => (v.item as AyahRow)?.ayah === target + 1)
        ) {
          landed.current = true;
        }
        return;
      }
      // Rows becoming visible without the reader's hand on the list — the
      // mount, the landing, the rows settling — are not reading.
      if (!readerScrolled.current) return;
      const row = first.item as AyahRow;
      if (typeof row?.ayah !== 'number') return;
      recordReading({
        surah: surahNumberRef.current,
        ayah: row.ayah,
        page: findPageForAyah(surahNumberRef.current, row.ayah),
        mode: 'withTranslation',
      });
    },
  );
  const surahNumberRef = useRef(surahNumber);
  useKeepLatest(surahNumberRef, surahNumber);

  // ── Auto-scroll to the playing ayah ─────────────────────────────────
  const lastAutoScrolled = useRef<number>(0);
  useEffect(() => {
    if (!playback.active || !playback.playing) return;
    if (playback.active.surah !== surahNumber) return;
    const idx = playback.active.ayah - 1;
    if (idx === lastAutoScrolled.current) return;
    // The list may hold a WINDOW of the surah rather than all of it (see
    // the landing), so its indices are offset. An ayah above the window
    // is not in the list at all — reciting from before where the reader
    // came in pulls the earlier rows in first, and the next ayah scrolls.
    const row = idx - windowStart;
    if (row < 0) {
      readEarlier();
      return;
    }
    lastAutoScrolled.current = idx;
    listRef.current?.scrollToIndex({
      index: row,
      viewPosition: 0.3,
      animated: true,
    });
  }, [playback.active, playback.playing, surahNumber, windowStart, readEarlier]);

  // ── Translation mode ────────────────────────────────────────────────
  const hideMode = quran.prefs.hideMode;
  const reviewName = hifzReview ? hifzAyahsName(surahNumber, hifzReview.from, hifzReview.to, t, i18n.language) : '';
  const reviewInk = hifzInk(Boolean(palette.isDark));
  // The rest of the surah held, revised on days of its own (#162).
  const reviewElsewhere =
    hifzReview && quran.hifz
      ? hifzElsewhereInSurah(
          quran.hifz.portions,
          surahNumber,
          hifzReview.ids ?? [hifzReview.id],
          dayOf(renderClock),
          t,
          i18n.language,
        )
      : null;
  // Where the way out of a sitting leads: the run's next surah, by name,
  // when it has one.
  const nextInRun = hifzReview?.rest?.length ? quran.hifz?.portions.find(x => x.id === hifzReview.rest![0]) : undefined;
  const nextName = nextInRun ? hifzSurahName(portionSpan(nextInRun).surah, i18n.language) : null;
  const leaveLabel = hifzReview?.practice
    ? nextName
      ? t('hifz.skipTo', { defaultValue: 'On to {{name}} ›', name: nextName })
      : t('hifz.reviewDone', 'Done')
    : nextName
      ? t('hifz.doneThen', { defaultValue: 'Done, then {{name}} ›', name: nextName })
      : t('hifz.reviewDone', 'Done');
  /** The rows of a merge that belong to the riwayah ayah on row `a`. */
  const joinedTo = (a: number): number[] => {
    const out: number[] = [];
    if (!ownRows) return out;
    for (let h = a + 1; h <= ownRows.length; h++) {
      const r = ownRows[h - 1];
      if (r.kind === 'joined' && r.into === a) out.push(h);
      else break;
    }
    return out;
  };
  const missed = hifzReview
    ? [...marks]
        .filter(([a, m]) => m === 'missed' && a >= hifzReview.from && a <= hifzReview.to)
        .map(([a]) => a)
    : [];
  const markAyah = (a: number, m: 'missed' | 'knew') => {
    setMarks(prev => new Map(prev).set(a, m));
    setHandMarked(prev => new Set(prev).add(a));
  };
  const reciteMissedAgain = () =>
    // Hidden again, to be recited once more; the mark stays until the
    // reader marks the ayah anew.
    setRevealed(prev => {
      const next = new Set(prev);
      for (const a of missed) {
        next.delete(a);
        for (const j of joinedTo(a)) next.delete(j);
      }
      return next;
    });
  const [peekAyah, setPeekAyah] = useState<number | null>(null);
  // Listening (docs/quran-recite-build.md §4.3): a second hand on the same
  // marks. An āyah it decides is revealed and marked as a tap would; one the
  // reader marked is left alone.
  const listen = useReviewRecite({
    reciting: reciting && Boolean(hifzReview),
    day: hifzReview?.day === true,
    surah: surahNumber,
    from: hifzReview?.from ?? 1,
    to: hifzReview?.to ?? 1,
    handMarked,
    onMark: (a, m) => {
      setMarks(prev => new Map(prev).set(a, m));
      setRevealed(prev => {
        const next = new Set(prev).add(a);
        for (const j of joinedTo(a)) next.add(j);
        return next;
      });
    },
    onDone: heard => {
      if (!hifzReview || hifzReview.practice) return;
      // This sitting's marks: the hand's where it marked, the session's elsewhere.
      const all = new Map<number, 'knew' | 'missed'>();
      for (const [key, m] of heard) {
        const [s, a] = key.split(':').map(Number);
        if (s === surahNumber && a >= hifzReview.from && a <= hifzReview.to && m !== 'unchecked') all.set(a, m);
      }
      for (const [a, m] of marks) if (handMarked.has(a)) all.set(a, m);
      if ((hifzReview.rest ?? []).length > 0) {
        // More of the run: straight on, one sheet at its end.
        addRunSitting({
          ids: hifzReview.ids ?? [hifzReview.id],
          missed: [...all].filter(([, m]) => m === 'missed').map(([a]) => ayahIndexOf(surahNumber, a)),
          checked: all.size,
        });
        settleSitting();
        afterSitting();
      } else {
        setReviewGrading(true);
      }
    },
  });
  const leaving = useRef<{ ids: string[]; missed: number[]; checked: number; heard: boolean; practice: boolean } | null>(null);
  useEffect(() => {
    leaving.current = hifzReview
      ? {
          ids: hifzReview.ids ?? [hifzReview.id],
          missed: [...marks].filter(([, m]) => m === 'missed').map(([a]) => ayahIndexOf(surahNumber, a)),
          checked: marks.size,
          heard: marks.size > handMarked.size,
          practice: hifzReview.practice === true,
        }
      : null;
  });
  useEffect(
    () => () => {
      const l = leaving.current;
      if (!l || l.practice || sittingSettled.current) return;
      const kept = takeRunSittings();
      if (l.heard) kept.push({ ids: l.ids, missed: l.missed, checked: l.checked });
      void keepUnconfirmed(kept);
    },
    [],
  );
  const listenLine = useReciteLine(listen.snap);
  // Following: the āyah being recited is kept a third of the way down,
  // unless the reader moved the list in the last five seconds.
  // A Hifz review that listens is followed the same way: its place is the
  // session's too, and it was left out — the list stayed where it was while
  // the recitation went on down the portion.
  const listenAyah =
    listen.active && listen.snap?.phase === 'listening' && listen.snap.cursor?.surah === surahNumber
      ? listen.snap.cursor.ayah
      : null;
  const reciteAyah = recite.cursor?.ayah ?? listenAyah;
  // While the hand holds the list, a chip says where the reciter is; a tap goes there.
  const followNow = useCallback(() => {
    handMovedAt.current = 0;
    setHandAway(false);
    if (reciteAyah == null) return;
    const row = reciteAyah - 1 - windowStart;
    if (row >= 0) {
      followScrolledAt.current = Date.now();
      listRef.current?.scrollToIndex({ index: row, viewPosition: 0.33, animated: true });
    }
  }, [reciteAyah, windowStart]);
  useEffect(() => {
    if (reciteAyah == null) {
      setHandAway(false);
      return;
    }
    if (Date.now() - handMovedAt.current < 5000) return;
    setHandAway(false);
    const row = reciteAyah - 1 - windowStart;
    if (row < 0) return;
    followScrolledAt.current = Date.now();
    listRef.current?.scrollToIndex({ index: row, viewPosition: 0.33, animated: true });
  }, [reciteAyah, windowStart]);
  // The āyah sheet open: the microphone closes while it is, and comes back after.
  useEffect(() => {
    const session = appReciteSession();
    const snap = session?.getSnapshot();
    if (!session || snap?.where?.kind !== 'ayahs') return;
    if (sheetVisible && (snap.phase === 'listening' || snap.phase === 'finding')) session.pauseRecite();
    else if (!sheetVisible && snap.phase === 'paused') void session.resumeRecite();
  }, [sheetVisible]);
  const reviewChecked = hifzReview
    ? [...revealed].filter(a => a >= hifzReview.from && a <= hifzReview.to).length
    : 0;
  // App-wide companion mode (v2.7.40): translation ⇄ tafsir under each ayah.
  const companionMode = quran.prefs.companionMode;
  const tafsirEdition = resolveTafsirEdition(
    quran.prefs.tafsirEditionId,
    settings.language,
  );

  // The two trails' markers, drawn beside the ayah number the way a
  // bookmark's bar is (#41): the reading marker when the reader pinned it,
  // the khatmah's when the plan is pinned here. Both, when both — they are
  // different promises and can share an ayah.
  const readingMark = drawnReadingPosition(quran);
  const khatmahMark = activeKhatmah(quran)?.position ?? null;

  const renderAyah = ({ item }: { item: AyahRow }) => {
    const { ayah, arabic } = item;
    const starred = isStarred(quran, surahNumber, ayah);
    const bookmark = findBookmark(quran, surahNumber, ayah);
    const readingHere =
      readingMark?.surah === surahNumber && readingMark.ayah === ayah;
    const khatmahHere =
      khatmahMark?.surah === surahNumber && khatmahMark.ayah === ayah;
    const isPlayingThis =
      playback.active?.surah === surahNumber &&
      playback.active?.ayah === ayah &&
      playback.playing;
    const wordIdx =
      activeWord &&
      activeWord.surah === surahNumber &&
      activeWord.ayah === ayah
        ? activeWord.wordIndex
        : -1;
    const translation = translations?.[ayah - 1] ?? '';
    // Held to peek: the āyah and any row joined to it, while the finger stays.
    const peeking = peekAyah != null && (peekAyah === ayah || joinedTo(peekAyah).includes(ayah));
    const isRevealed = revealed.has(ayah) || peeking;
    // Under review, the portion's ayahs hide everything: the translation
    // would be a prompt, and reciting from memory is reciting without one.
    const inReview =
      hifzReview != null && reciting && ayah >= hifzReview.from && ayah <= hifzReview.to;
    const maskArabic = (inReview || hideMode === 'arabic') && !isRevealed;
    // Listening from memory: the translation of what is still to come would
    // be a prompt — until the āyah is tapped to be seen, words and all.
    const ayahLooked = reciteOn && [...(recite.states.get(ayah)?.values() ?? [])].includes('peeked');
    const maskByRecite =
      reciteOn && recite.hidden && recite.cursor != null && ayah >= recite.cursor.ayah && !ayahLooked;
    const maskTranslation =
      ((inReview || hideMode === 'translation') && !isRevealed) ||
      maskByRecite;
    // Under a review: what sits under the ayah once it is checked — nothing,
    // if the reader asked for the Arabic alone while revising.
    // The portion under revision is the Arabic alone when the reader asked
    // for that ("Arabic only while revising") — in the read-over as much
    // as once hidden and checked: commentary under every ayah is not what
    // a page is memorised from. Hidden and unchecked, it is hidden anyway.
    const inPortion = hifzReview != null && ayah >= hifzReview.from && ayah <= hifzReview.to;
    const hideCompanion =
      (inReview && !isRevealed) || (inPortion && quran.prefs.hifzReviewHideCompanion !== false);

    // The reader's riwayah, when revising in one (`ownRows`).
    const own = ownRows?.[ayah - 1];
    const ownText = own?.kind === 'text' ? own : null;
    const joinedInto = own?.kind === 'joined' ? own.into : null;
    const shownArabic = ownText ? ownText.text : arabic;
    const ownWords: WarshTajweedWord[] | null =
      ownText && warshData
        ? ownText.ayahs.flatMap((a, i) => warshAyahWords(warshData, a, ownText.parts[i]))
        : null;

    const words = arabic.split(' ');
    // The tajwīd colours, when the muṣḥaf is in them: the āyah is drawn
    // from the page's own colour fonts, word for word, as the page and the
    // āyah sheet draw it (`TajweedAyahGlyphs`) — the bundled text has no
    // colours to give. A riwayah revised in its own text keeps that text.
    // While listening the text is drawn word by word so heard words can be lit.
    const reciteStates = reciteOn ? recite.states.get(ayah) : undefined;
    const coloured = hafsColours && !ownText && !reciteStates;
    // The bundled text opens a surah's first āyah with the basmalah; the
    // page fonts' first āyah is the āyah alone, with the basmalah a line
    // of its own above it, in plain ink — as on the page.
    const leadingBasmalah =
      coloured && ayah === 1 && surahNumber !== 1 && surahNumber !== 9 && words.length > 4
        ? words.slice(0, 4).join(' ')
        : null;
    const plainArabic = (
      <Text
        style={[styles.ayahArabic, { color: palette.text, textAlign: arabicAlign }]}
        accessibilityLabel={arabic}>
        {arabic}
      </Text>
    );
    // The timing counts QPC's words; the text is Tanzil's. Map one onto
    // the other, or the lit word drifts by one past every pause mark and
    // the basmalah lights on every first ayah — see `countedWords.ts`.
    // The lit word is counted in the Ḥafṣ words its timing is cut to: not
    // on another riwayah's text.
    const litIndex =
      wordIdx >= 0 && !ownText
        ? (countedWordIndices(surahNumber, ayah, words)[wordIdx] ?? -1)
        : -1;

    // Word by word, where it can be: not over a hidden āyah, nor under a
    // Hifz review even once revealed (the reader is checking a recitation,
    // not studying), nor in another riwayah's text.
    // Never in a hifz view: roots and meanings under each word are for
    // studying a passage, and this is the page it is recited from.
    const studyBlocks = wordByWord && !ownText && joinedInto == null && !maskArabic && !hifzReview && !reciteStates;
    const arabicNode = coloured ? (
      <View accessible accessibilityLabel={arabic} style={styles.ayahGlyphs}>
        <TajweedAyahGlyphs
          surah={surahNumber}
          ayah={ayah}
          fontSize={AYAH_GLYPH_SIZE}
          color={palette.textSolid}
          glyphs="tajweed"
          fallback={plainArabic}
          header={
            leadingBasmalah ? (
              <Text style={[styles.ayahArabic, { color: palette.text, textAlign: arabicAlign }]}>
                {leadingBasmalah}
              </Text>
            ) : null
          }
        />
      </View>
    ) : (
      <Text
        style={[styles.ayahArabic, { color: palette.text, textAlign: arabicAlign }]}
        accessibilityLabel={arabic}>
        {reciteStates && !ownText
          ? (() => {
              // Each token's counted word (pause marks ride with the word before).
              const counted = countedWordIndices(surahNumber, ayah, words);
              return words.map((w, i) => {
                let pos = 0;
                for (let c = 0; c < counted.length && counted[c] <= i; c++) pos = c + 1;
                const isCursor = recite.cursor?.ayah === ayah && recite.cursor.position === pos;
                // "I said it" (plan E6): a word shown as not heard, tapped, is heard.
                const notHeard = recite.hidden && pos > 0 && reciteStates.get(pos) === 'muted';
                return (
                  <Text
                    key={i}
                    onPress={notHeard ? () => recite.saidIt(ayah, pos) : undefined}
                    accessibilityHint={notHeard ? t('recite.saidIt', 'I said it') : undefined}
                    style={
                      pos > 0
                        ? reciteWordStyle(
                            reciteStates.get(pos),
                            isCursor,
                            recite.hidden,
                            palette,
                            recite.cursor == null ||
                              ayah > recite.cursor.ayah ||
                              (ayah === recite.cursor.ayah && pos >= recite.cursor.position),
                          )
                        : undefined
                    }>
                    {w}
                    {i < words.length - 1 ? ' ' : ''}
                  </Text>
                );
              });
            })()
          : litIndex >= 0
          ? words.map((w, i) => (
              <Text
                key={i}
                style={
                  i === litIndex
                    ? {
                        color: palette.accentSolid,
                        backgroundColor: palette.accentBg,
                      }
                    : undefined
                }>
                {w}
                {i < words.length - 1 ? ' ' : ''}
              </Text>
            ))
          : arabic}
      </Text>
    );

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('quran.ayahA11y', {
          defaultValue: 'Ayah {{ayah}} — tap for actions',
          ayah,
        })}
        onLongPress={
          inReview && !revealed.has(ayah)
            ? () => {
                // Held: shown while held, hidden again on release. Listening
                // counts it as looked at (missed); without it nothing is marked.
                const head = joinedInto ?? ayah;
                setPeekAyah(head);
                listen.peek(head);
              }
            : undefined
        }
        onPressOut={() => {
          if (peekAyah != null) setPeekAyah(null);
        }}
        onPress={() => {
          if ((inReview || hideMode !== 'none') && !isRevealed) {
            // A row joined to the ayah above is checked with it, both ways.
            const head = joinedInto ?? ayah;
            setRevealed(prev => {
              const next = new Set(prev).add(head);
              for (const j of joinedTo(head)) next.add(j);
              return next;
            });
            if (inReview) listen.tapShown(head);
            return;
          }
          if (inReview) {
            // Shown, and tapped again: hidden again, to be recited once more.
            // Its mark, if it has one, stays until it is marked anew.
            const head = joinedInto ?? ayah;
            setRevealed(prev => {
              const next = new Set(prev);
              next.delete(head);
              for (const j of joinedTo(head)) next.delete(j);
              return next;
            });
            listen.tapShown(head);
            return;
          }
          // While the list listens, a tap is the hand on the recitation (the
          // āyah being recited from memory shown or hidden again; any other,
          // "I am here"), not the āyah's sheet — which closes the microphone.
          if (reciteOn && tapAyahsReciteAt(surahNumber, ayah)) return;
          setSelectedAyah(ayah);
          setSelectedWord(undefined);
          setSheetScrollAudio(false);
          setSheetVisible(true);
        }}
        style={[
          styles.ayahCard,
          {
            backgroundColor: isPlayingThis ? palette.accentBg : palette.card,
            ...cardEdgeStyle(palette),
          },
        ]}>
        <View style={styles.ayahMetaRow}>
          {bookmark ? (
            <View
              style={[
                styles.bookmarkBar,
                { backgroundColor: BOOKMARK_COLORS[bookmark.color] },
              ]}
            />
          ) : null}
          {khatmahHere ? (
            <View style={[styles.markerPill, { borderColor: KHATMAH_COLOR }]}>
              <View style={[styles.markerDot, { backgroundColor: KHATMAH_COLOR }]} />
              <Text style={[styles.markerLabel, { color: KHATMAH_COLOR }]}>
                {t('quran.khatmahMarkerLabel', 'Khatmah')}
              </Text>
            </View>
          ) : null}
          {readingHere ? (
            <View style={[styles.markerPill, { borderColor: READING_COLOR }]}>
              <View style={[styles.markerDot, { backgroundColor: READING_COLOR }]} />
              <Text style={[styles.markerLabel, { color: READING_COLOR }]}>
                {t('quran.readingMarkerLabel', 'Reading')}
              </Text>
            </View>
          ) : null}
          {starred ? (
            <Text style={{ color: palette.accentSolid, fontSize: TYPE.footnote.fontSize }}>★</Text>
          ) : null}
          <Text
            style={[
              styles.ayahNumber,
              // Missed in the last sitting: the read-over points at it.
              { color: hifzReview?.missed?.includes(ayah) && !reciting ? palette.danger : palette.accent },
            ]}>
            {hifzReview?.missed?.includes(ayah) && !reciting ? `${ayah} ↺` : ayah}
          </Text>
        </View>
        {joinedInto != null ? (
          // In this riwayah the ayah above runs on through this one.
          <Text style={[styles.masked, styles.maskedUpright, { color: palette.muted }]}>
            {t('hifz.joinedAbove', {
              defaultValue: 'In {{riwayah}} this is part of ayah {{ayah}}, above',
              riwayah: riwayahLabel(shownRiwayah),
              ayah: joinedInto,
            })}
          </Text>
        ) : maskArabic ? (
          <Text style={[styles.masked, inReview && styles.maskedUpright, { color: inReview ? palette.text : palette.muted }]}>
            {inReview
              ? t('hifz.reviewTapToCheck', 'Recite it, then tap to check')
              : t('quran.tapToReveal', 'Tap to reveal')}
          </Text>
        ) : ownWords ? (
          <Text
            style={[styles.ayahArabic, { color: palette.text, textAlign: arabicAlign }, ownFont ? { fontFamily: ownFont } : null]}
            accessibilityLabel={shownArabic}>
            {ownWords.map((w, wi) => (
              <Text key={wi}>
                {wi > 0 ? ' ' : ''}
                {shapedRuns(w.runs).map((run, ri) =>
                  run.rule ? (
                    <Text key={ri} style={{ color: tajweedInk(run.rule, isDark) }}>
                      {run.text}
                    </Text>
                  ) : (
                    run.text
                  ),
                )}
              </Text>
            ))}
          </Text>
        ) : ownText ? (
          <Text
            style={[styles.ayahArabic, { color: palette.text, textAlign: arabicAlign }, ownFont ? { fontFamily: ownFont } : null]}
            accessibilityLabel={shownArabic}>
            {shownArabic}
          </Text>
        ) : studyBlocks ? (
          <AyahWordBlocks
            surah={surahNumber}
            ayah={ayah}
            arabic={arabic}
            glyphs={hafsColours ? 'tajweed' : 'v2'}
            line={studyLine}
            litWord={wordIdx}
            onWord={openWord}
            fallback={arabicNode}
            arabicStyle={styles.ayahArabic}
            captionSize={captionStyle.fontSize}
            captionLineHeight={captionStyle.lineHeight ?? Math.round(captionStyle.fontSize * 1.3)}
          />
        ) : (
          arabicNode
        )}
        {/* With the Arabic and hidden with it: a line that says the ayah
            is as much a prompt as the ayah. */}
        {!maskArabic && !ownText && joinedInto == null ? (
          <TransliterationLine text={transliterations?.[String(ayah)] ?? ''} />
        ) : null}
        {inReview && isRevealed && joinedInto == null ? (
          // How it went, for this ayah: what the grade at Done is chosen
          // from, and what "recite the missed again" hides once more.
          <View style={styles.markRow}>
            {(['missed', 'knew'] as const).map(m => {
              const on = marks.get(ayah) === m;
              const label =
                m === 'missed' ? t('hifz.markMissed', 'Missed it') : t('hifz.markKnew', 'Knew it');
              return (
                <Pressable
                  key={m}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={label}
                  onPress={() => markAyah(ayah, m)}
                  style={({ pressed }) => [
                    styles.markBtn,
                    {
                      borderColor: on ? (m === 'knew' ? HIFZ_COLOR : palette.danger) : palette.border ?? palette.muted,
                      backgroundColor: on ? palette.bg : palette.card,
                    },
                    pressed && { opacity: 0.7 },
                  ]}>
                  <Text
                    style={[
                      styles.markText,
                      { color: on ? (m === 'knew' ? hifzInk(isDark) : palette.danger) : palette.muted },
                    ]}>
                    {m === 'missed' ? '✕ ' : '✓ '}
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {hideCompanion ? null : companionMode === 'tafsir' ? (
          maskTranslation ? (
            // Hidden by listening: no "Tap to reveal" — a tap there is the
            // hand on the recitation, and only on the āyah being recited
            // does it show anything.
            maskByRecite ? null : (
              <Text style={[styles.masked, { color: palette.muted }]}>
                {t('quran.tapToReveal', 'Tap to reveal')}
              </Text>
            )
          ) : (
            <TafsirRowText
              surah={surahNumber}
              ayah={ayah}
              editionId={tafsirEdition.id}
              rtl={tafsirEdition.rtl}
            />
          )
        ) : translations == null ? (
          <View
            style={[styles.skeleton, { backgroundColor: palette.accentBg }]}
          />
        ) : maskTranslation && translation ? (
          maskByRecite ? null : (
            <Text style={[styles.masked, { color: palette.muted }]}>
              {t('quran.tapToReveal', 'Tap to reveal')}
            </Text>
          )
        ) : translation ? (
          <Text
            style={[
              styles.ayahTranslation,
              readingText.style(READING_BASE),
              { color: palette.muted },
              translationSide.style,
            ]}>
            {translationSide.open + translation + translationSide.close}
          </Text>
        ) : null}
      </Pressable>
    );
  };

  const header = (
    <View
      style={[
        styles.header,
        { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
      ]}>
      <Text style={[styles.surahArabic, { color: palette.text }]}>
        {surah.arabic}
      </Text>
      {!isArabic ? (
        <Text style={[styles.surahRomanized, { color: palette.text }]}>
          {surah.romanized}
        </Text>
      ) : null}
      <Text style={[styles.surahMeta, { color: palette.muted }]}>
        {isArabic ? '' : `${surah.english} · `}
        {t('quran.ayahCount', { count: surah.ayahCount })}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('quran.companionTitle', 'Under each verse')}
        onPress={() => setEditionPickerVisible(true)}
        style={styles.editionRow}>
        <Text style={[styles.editionLabel, { color: palette.muted }]}>
          {/* Mode + edition, e.g. "Tafsir: Ibn Kathir (abridged)" — the
              app-wide companion choice (v2.7.40). */}
          {`${
            companionChoice.mode === 'tafsir'
              ? t('quran.tafsir', 'Tafsir')
              : t('quran.viewToggleTranslation', 'Translation')
          }: ${companionChoice.editionLabel}`}
        </Text>
        <Text style={[styles.editionHint, { color: palette.accent }]}>
          {t('quran.tapToPick', 'choose')}
        </Text>
      </Pressable>
      {wordStudyOffered && !hifzReview ? (
        // Word by word: on at once when the set is here; otherwise asked
        // first, in the app's own sheet — it is a download.
        <View style={styles.wordByWordRow}>
          <Text style={[styles.editionLabel, { color: palette.muted }]}>
            {t('wordStudy.wordByWord', 'Word by word')}
          </Text>
          <Switch
            accessibilityLabel={t('wordStudy.wordByWord', 'Word by word')}
            value={wordByWord}
            onValueChange={next => {
              if (next && !studyHere) setWordByWordAsk(true);
              else setQuranPrefs({ wordByWord: next });
            }}
            trackColor={{ true: palette.accentSolid, false: solidColor(palette, 'border') }}
            thumbColor="#ffffff" // tokens-ok-line: a Switch thumb stays light in both states, as SettingsToggleRow's
          />
        </View>
      ) : null}
      {hideMode !== 'none' && !hifzReview ? (
        <Text style={[styles.hideHint, { color: palette.accentSolid }]}>
          {t('quran.hideModeActive', {
            defaultValue: 'Memorization mode: {{what}} hidden — tap an ayah to reveal',
            what:
              hideMode === 'arabic'
                ? t('quran.hideArabic', 'Arabic')
                : t('quran.hideTranslation', 'Translation'),
          })}
        </Text>
      ) : null}
    </View>
  );

  return (
    // Every ayah card's Arabic and translation: the app's actions, not a selection (noTextSelection).
    // Beside an iPhone's vertical bar: clear of the column. This route opts
    // out of the navigators' padding for the muṣḥaf, which draws its own
    // column; the verse-by-verse cards ran on under the bar and its clock.
    // Null on every other device (AGENTS.md §8).
    <View style={[{ flex: 1, backgroundColor: palette.bg }, NO_TEXT_SELECTION, columnPad]}>
      {/* The download strip — the ayah sheet below starts the per-surah
          tilāwah download and then closes, so this is where it can be
          watched from. iOS floats its header over the content, so the
          strip clears it; Android's is opaque and in flow. */}
      {stripShowsRun(download) ? (
        <QuranDownloadStripView
          run={download}
          top={Platform.OS === 'ios' ? headerHeight : 0}
        />
      ) : null}
      {rows == null ? (
        // The list is NOT mounted yet, and that is the fix rather than an
        // oversight: `initialScrollIndex` is read at mount and never
        // again, so a list mounted against an empty array can only ever
        // open at the top. The header and the same card the empty state
        // used, so nothing about this moment looks different.
        <View style={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}>
          {header}
          <View
            style={[
              styles.comingSoon,
              { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
            ]}>
            <Text style={[styles.comingSoonText, { color: palette.muted }]}>
              {t('quran.loading', 'Loading…')}
            </Text>
          </View>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={windowed ?? rows}
          keyExtractor={r => String(r.ayah)}
          renderItem={renderAyah}
          // Only once the window reaches the top of the surah. Drawn above
          // ayah 250 it would be a lie about where the reader is.
          ListHeaderComponent={windowStart === 0 ? header : undefined}
          // Reading backwards: the rows above arrive a chunk at a time and
          // this is what stops them shoving the page down as they land.
          // From row 0, which at a landing is the āyah asked for. Held from
          // row 1, the page followed the SECOND row: the landed āyah's
          // translation arrives after its Arabic, the row grows, and the
          // list scrolled down by that much to keep the next āyah where it
          // was — 2:282 opened 1,300 points into its own translation.
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          ListEmptyComponent={
            <View
              style={[
                styles.comingSoon,
                { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
              ]}>
              <Text style={[styles.comingSoonText, { color: palette.muted }]}>
                {t('quran.comingSoon')}
              </Text>
            </View>
          }
          contentContainerStyle={[
            styles.scroll,
            // Under review the bar sits over the foot of the list; the last
            // ayah of the portion has to be able to scroll clear of it.
            { paddingBottom: insets.bottom + 24 + (hifzReview ? REVIEW_BAR_ROOM : 0) + (recite.active || recite.resumeAyah != null || memorise.place ? RECITE_BAR_ROOM : 0) },
          ]}
          contentInsetAdjustmentBehavior="automatic"
          initialNumToRender={LIST_FIRST_ROWS}
          maxToRenderPerBatch={10}
          windowSize={9}
          onScrollToIndexFailed={info => {
            // Only recitation's auto-scroll can reach here — the landing
            // does not scroll at all any more. Without `getItemLayout`,
            // `scrollToIndex` refuses any index above the highest cell it
            // has measured, so go as far as the list HAS measured and
            // leave it: a listener whose ayah is off past unmeasured rows
            // is better served by the list catching up on the next ayah
            // than by a retry loop chasing this one. The loop that used
            // to live here is what made opening a surah cost three
            // seconds of walking.
            const reach = Math.max(
              0,
              Math.min(info.index, info.highestMeasuredFrameIndex),
            );
            listRef.current?.scrollToIndex({ index: reach, animated: false });
          }}
          viewabilityConfig={VIEWABILITY}
          onViewableItemsChanged={onViewableItemsChanged}
          onScrollBeginDrag={onDragBegin}
          onScroll={onScroll}
          onScrollEndDrag={onScrollEndDrag}
          scrollEventThrottle={200}
        />
      )}
      <MiniPlayer />
      {reciteOn && recite.kind !== 'memorise' && !memorise.place ? (
        <ReciteAyahsBar
          recite={recite}
          bottom={insets.bottom}
          resume={
            recite.resumeAyah != null
              ? t('recite.continueFromAyah', { defaultValue: 'Continue from ayah {{ayah}}', ayah: recite.resumeAyah })
              : null
          }
        />
      ) : null}
      {((reciteOn && recite.kind === 'ayahs') || listenAyah != null) && handAway && reciteAyah != null ? (
        <ReciteFollowChip
          label={t('recite.followingAyah', { defaultValue: 'Following ayah {{ayah}}', ayah: reciteAyah })}
          onPress={followNow}
          bottom={insets.bottom + RECITE_BAR_ROOM}
        />
      ) : null}
      {reciteOn ? <MemoriseBar m={memorise} bottom={insets.bottom} /> : null}
      {reciteOn ? <ReciteFirstSheet visible={memorise.firstSheet} onClose={() => memorise.setFirstSheet(false)} /> : null}
      {reciteOn ? <ReciteFirstSheet visible={recite.firstSheet} onClose={() => recite.setFirstSheet(false)} /> : null}

      {/* The review bar (#121): what is being recited, how much of it has
          been checked, and Done — which asks how it went. At the foot, so
          it is there whatever the list has scrolled to. */}
      {hifzReview ? (
        <View
          style={[
            styles.reviewBar,
            {
              backgroundColor: palette.card,
              borderTopColor: palette.border ?? palette.muted,
              paddingBottom: insets.bottom + SPACING.sm,
            },
          ]}>
          {!reciting ? (
            <>
              <View style={styles.reviewText}>
                <Text style={[styles.reviewTitle, { color: palette.text }]} numberOfLines={1}>
                  {t('hifz.preparing', { defaultValue: 'Read {{name}} over', name: reviewName })}
                </Text>
                <Text style={[styles.reviewSub, { color: palette.muted }]} numberOfLines={2}>
                  {t('hifz.prepareSub', 'When you are ready, hide it and recite from memory.')}
                </Text>
                {reviewElsewhere ? (
                  <Text testID="hifz-review-elsewhere" style={[styles.reviewSub, { color: palette.muted }]} numberOfLines={2}>
                    {reviewElsewhere}
                  </Text>
                ) : null}
              </View>
              {listen.available && listen.resumeAt != null ? (
                // A sitting a call or leaving ended (plan E10): on where it was, its marks back.
                <Pressable
                  testID="hifz-continue-reciting"
                  accessibilityRole="button"
                  onPress={() => {
                    setReciting(true);
                    listen.resume(hifzReview.ids ?? [hifzReview.id]);
                  }}
                  style={({ pressed }) => [styles.missedAgain, { borderColor: reviewInk }, pressed && { opacity: 0.7 }]}>
                  <Text style={[styles.missedAgainText, { color: reviewInk }]} numberOfLines={1}>
                    {t('recite.continueFromAyah', { defaultValue: 'Continue from ayah {{ayah}}', ayah: listen.resumeAt })}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                testID="hifz-start-reciting"
                accessibilityRole="button"
                accessibilityLabel={t('hifz.startReciting', 'Hide and recite')}
                onPress={() => {
                  setRevealed(new Set());
                  setMarks(new Map());
                  setReciting(true);
                }}
                style={({ pressed }) => [
                  styles.reviewDone,
                  { backgroundColor: HIFZ_COLOR },
                  pressed && { opacity: 0.7 },
                ]}>
                <Text style={styles.reviewDoneText}>{t('hifz.startReciting', 'Hide and recite')}</Text>
              </Pressable>
            </>
          ) : (
            // RECITING. Two lines: what is going on, then what can be done
            // about it — and the one thing a reader in the middle of a
            // recitation reaches for is the text, so that is the button.
            // Leaving (or going on) is beside it and quieter: it used to be
            // the loudest thing on the screen, and in practice it does the
            // least — it records nothing.
            <View style={styles.reviewText}>
              <Text style={[styles.reviewTitle, { color: palette.text }]} numberOfLines={1}>
                {hifzReview.practice
                  ? t('hifz.practising', {
                      defaultValue: 'Practising {{name}} from memory',
                      name: reviewName,
                    })
                  : t('hifz.reviewing', {
                      defaultValue: 'Reciting {{name}} from memory',
                      name: reviewName,
                    })}
              </Text>
              <Text style={[styles.reviewSub, { color: palette.muted }]} numberOfLines={1}>
                {listenLine ??
                  t('hifz.reviewChecked', {
                    defaultValue: '{{done}} of {{total}} checked — tap an ayah to check it',
                    done: reviewChecked,
                    total: hifzReview.to - hifzReview.from + 1,
                  })}
              </Text>
              <View style={styles.reviewActions}>
                {/* Back to the read-over. Nothing is recorded by looking;
                    "Hide and recite" starts the checks afresh. */}
                <Pressable
                  testID="hifz-show-again"
                  accessibilityRole="button"
                  onPress={() => setReciting(false)}
                  style={({ pressed }) => [
                    styles.reviewDone,
                    { backgroundColor: HIFZ_COLOR },
                    pressed && { opacity: 0.7 },
                  ]}>
                  <Text style={styles.reviewDoneText} numberOfLines={1}>
                    {t('hifz.showAgain', 'Show the text')}
                  </Text>
                </Pressable>
                {listen.available ? (
                  <ReciteMicButton
                    active={listen.active}
                    level={listen.snap?.level ?? 0}
                    onPress={() => (listen.active ? listen.stop() : void listen.start())}
                  />
                ) : null}
                <ReciteNoticeButton snap={listen.snap} ink={reviewInk} onStepAside={listen.stop} />
                {missed.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('hifz.reciteMissedAgain', {
                      defaultValue: 'Recite the {{count}} missed again',
                      count: missed.length,
                    })}
                    onPress={reciteMissedAgain}
                    style={({ pressed }) => [
                      styles.missedAgain,
                      { borderColor: palette.danger },
                      pressed && { opacity: 0.7 },
                    ]}>
                    <Text style={[styles.missedAgainText, { color: palette.danger }]} numberOfLines={1}>
                      {t('hifz.missedAgain', { defaultValue: '↺ {{count}} missed', count: missed.length })}
                    </Text>
                  </Pressable>
                ) : null}
                {/* Practised ahead of its day and it went as a recitation
                    should: the reader may say so, and it is graded like
                    one. */}
                {hifzReview.practice ? (
                  <Pressable
                    testID="hifz-count-practice"
                    accessibilityRole="button"
                    accessibilityLabel={t('hifz.countIt', 'Count it as recited')}
                    onPress={() => setReviewGrading(true)}
                    style={({ pressed }) => [styles.missedAgain, { borderColor: reviewInk }, pressed && { opacity: 0.7 }]}>
                    <Text style={[styles.missedAgainText, { color: reviewInk }]} numberOfLines={1}>
                      {t('hifz.countItShort', 'Count it')}
                    </Text>
                  </Pressable>
                ) : null}
                <View style={styles.reviewSpring} />
                {/* The way out, saying where it leads: on its day, "Done"
                    asks how it went; in practice it records nothing; and
                    with more of the run to come it names the surah it
                    goes on to. */}
                <Pressable
                  testID="hifz-review-leave"
                  accessibilityRole="button"
                  accessibilityLabel={leaveLabel}
                  hitSlop={8}
                  onPress={() => {
                    if (hifzReview.practice) afterSitting();
                    else setReviewGrading(true);
                  }}
                  style={({ pressed }) => [styles.reviewLeave, pressed && { opacity: 0.6 }]}>
                  <Text style={[styles.reviewLeaveText, { color: reviewInk }]} numberOfLines={1}>
                    {leaveLabel}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      ) : null}
      {listen.available ? (
        <ReciteFirstSheet visible={listen.firstSheet} onClose={() => listen.setFirstSheet(false)} />
      ) : null}
      {hifzReview ? (
        <ChoiceSheet
          visible={reviewGrading}
          onClose={() => setReviewGrading(false)}
          title={t('hifz.gradeTitle', { defaultValue: 'How did {{name}} go?', name: reviewName })}
          choices={reviewChoices}
        />
      ) : null}

      {/* While a range's end is being picked on the page (rangePick.ts). */}
      <RangePickBanner />
      {selectedAyah != null ? (
        <AyahActionSheet
          visible={sheetVisible}
          onClose={() => setSheetVisible(false)}
          surah={surahNumber}
          ayah={selectedAyah}
          page={findPageForAyah(surahNumber, selectedAyah)}
          word={selectedWord}
          wordAsked={selectedWord != null}
          scrollToAudio={sheetScrollAudio}
          showHideForReview
          onMemorise={reciteOn ? (_s, a) => void memorise.start(a) : undefined}
        />
      ) : null}
      <ChoiceSheet
        visible={wordByWordAsk}
        title={t('wordStudy.wordByWord', 'Word by word')}
        subject={t('wordStudy.offerBody', 'The meaning, root and grammar of every word, from the Quranic Arabic Corpus. About 5 MB.')}
        choices={[
          {
            id: 'download',
            title: t('wordStudy.downloadAndShow', 'Download and turn on'),
            onPress: () => {
              setQuranPrefs({ wordByWord: true });
              queueQuranDownload({ kind: 'wordStudy' });
            },
          },
        ]}
        onClose={() => setWordByWordAsk(false)}
      />

      {/* App-wide companion-text picker (v2.7.40, replaces the
          translation-only picker from task #124): mode + edition, shared
          with the Quran index page and Settings. */}
      <CompanionTextSheet
        visible={editionPickerVisible}
        onClose={() => setEditionPickerVisible(false)}
      />
    </View>
  );
}

/**
 * Per-row tafsir text (v2.7.40) — lazy: fetched (or read from the offline
 * cache) when the row mounts, so long surahs only load what scrolls into
 * view. Long tafsir collapses to a few lines with a Show-more expand.
 */
function TafsirRowText({
  surah,
  ayah,
  editionId,
  rtl,
}: {
  surah: number;
  ayah: number;
  editionId: string;
  rtl: boolean;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const readingText = useReadingText();
  const layoutRtl = useLayoutRtl();
  // undefined = loading, null = unavailable (offline + uncached).
  const [passage, setPassage] = useState<
    { text: string; from: number; to: number } | null | undefined
  >(undefined);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setPassage(undefined);
    setExpanded(false);
    void loadTafsirPassage(editionId, surah, ayah).then(loaded => {
      if (!cancelled) setPassage(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [editionId, surah, ayah]);
  const text = passage === undefined ? undefined : (passage?.text ?? null);

  if (text === undefined) {
    return (
      <View style={[styles.skeleton, { backgroundColor: palette.accentBg }]} />
    );
  }
  if (text === null) {
    return (
      <Text
        style={[
          styles.ayahTranslation,
          readingText.style(READING_BASE),
          { color: palette.muted },
        ]}>
        {t(
          'quran.tafsirUnavailable',
          'Tafsir unavailable — connect to the internet once to download it.',
        )}
      </Text>
    );
  }
  // A commentary on a passage (#162): said once, under its first ayah and
  // headed with the ayahs it covers; under the others, where it is.
  const shared = passage != null && passage.from < passage.to;
  if (shared && ayah > passage.from) {
    return (
      <Text
        style={[
          styles.ayahTranslation,
          readingText.style(READING_BASE),
          { color: palette.muted, fontStyle: 'italic' },
        ]}>
        {t('quran.tafsirPassageAbove', {
          defaultValue: 'The tafsir of ayahs {{from}}–{{to}} is under ayah {{from}}.',
          from: passage.from,
          to: passage.to,
        })}
      </Text>
    );
  }
  const long = text.length > 420;
  return (
    <>
      {shared ? (
        <Text style={[styles.tafsirPassageHead, { color: palette.accentSolid }]}>
          {t('quran.tafsirPassage', {
            defaultValue: 'Tafsir of ayahs {{from}}–{{to}}',
            from: passage.from,
            to: passage.to,
          })}
        </Text>
      ) : null}
      <Text
        numberOfLines={expanded ? undefined : 6}
        style={[
          styles.ayahTranslation,
          readingText.style(READING_BASE),
          { color: palette.muted },
          { writingDirection: rtl ? 'rtl' : 'ltr', textAlign: ownSideAlign(rtl, layoutRtl) },
        ]}>
        {text}
      </Text>
      {long ? (
        // Own Pressable — claims the touch so the row's action-sheet press
        // doesn't also fire when expanding the tafsir.
        <Pressable
          hitSlop={6}
          accessibilityRole="button"
          onPress={() => setExpanded(v => !v)}>
          <Text
            style={{
              color: palette.accentSolid,
              fontSize: TYPE.label.fontSize,
              fontWeight: '500',
              marginTop: SPACING.xs,
            }}>
            {expanded
              ? t('quran.showLess', 'Show less')
              : t('quran.showMore', 'Show more')}
          </Text>
        </Pressable>
      ) : null}
    </>
  );
}


/**
 * The header's leading slot: the back arrow and the size control, as one
 * row. Its own sheet rather than a line in `styles` below, because this
 * is header chrome handed to the navigator — it is not laid out with the
 * list, and it is built inside a `setOptions` effect that must not reach
 * for anything that re-renders.
 */
const headerSide = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  padStart: { paddingStart: SPACING.sm },
});

const styles = StyleSheet.create({
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  scroll: { padding: SPACING.lg, gap: SPACING.md },
  header: {
    padding: SPACING.xl,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  surahArabic: { fontSize: 32, lineHeight: 62, ...arabicTextStyle('body') }, // tokens-ok-line: display or Arabic scale, sized by hand
  surahRomanized: { fontSize: TYPE.title3.fontSize, fontWeight: '500' },
  surahMeta: { fontSize: TYPE.label.fontSize },
  wordByWordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    // The row is as wide as its two parts, so space-between leaves them
    // touching on iOS: the gap is what keeps the label off the switch.
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
  editionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    // Wraps rather than squeezes. "Tafsir: التفسير الميسر" next to the
    // CHOOSE hint overruns a narrow header, and a row that cannot wrap
    // fits itself by shrinking its children — which truncated the
    // edition's name away and left the bare word "Tafsir". Same fault
    // as the chips in AyahActionSheet, same fix.
    flexWrap: 'wrap',
    gap: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  editionLabel: { fontSize: TYPE.label.fontSize, flexShrink: 0 },
  editionHint: {
    fontSize: TYPE.label.fontSize,
    flexShrink: 0,
    fontWeight: '400',
  },
  hideHint: { fontSize: TYPE.label.fontSize, fontWeight: '400', textAlign: 'center', marginTop: SPACING.sm },
  reviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  reviewText: { flex: 1, minWidth: 0 },
  reviewTitle: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  reviewSub: { fontSize: TYPE.footnote.fontSize, marginTop: 1 },
  reviewActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SPACING.sm, marginTop: SPACING.sm },
  reviewSpring: { flex: 1 },
  reviewLeave: { minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACING.xs },
  reviewLeaveText: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  reviewDone: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm, borderRadius: RADIUS.full },
  markRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  markBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  markText: { fontSize: TYPE.callout.fontSize, fontWeight: '600' },
  missedAgain: {
    minHeight: 44,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: SPACING.sm,
  },
  missedAgainText: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  reviewDoneText: { color: '#fff', fontSize: TYPE.callout.fontSize, fontWeight: '600' },
  ayahCard: { padding: SPACING.lg, borderRadius: RADIUS.md, gap: SPACING.md, marginTop: SPACING.md },
  ayahMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
  },
  bookmarkBar: { width: 18, height: 5, borderRadius: RADIUS.xs },
  markerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  markerDot: { width: 6, height: 6, borderRadius: RADIUS.full },
  markerLabel: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  ayahNumber: { fontSize: TYPE.footnote.fontSize, fontWeight: '500', fontVariant: ['tabular-nums'] },
  ayahArabic: {
    fontSize: TYPE.title2.fontSize,
    // Amiri Quran carries tall stacked diacritics — ~2.2× line height
    // keeps fatha/kasra clusters unclipped (see arabicTextStyle docs).
    lineHeight: 54,
    // Room under the last line, taken back from the layout. The face's
    // ink runs below the line it is set on — the tail of a final م with a
    // kasra under it ("ٱلرَّحِيمِ", "ٱلْعَظِيمِ") — and a Text is cut at its own
    // bottom edge, which is the last line's. The padding moves that edge
    // down past the ink; the margin keeps what follows where it was.
    paddingBottom: ARABIC_INK_BELOW,
    marginBottom: -ARABIC_INK_BELOW,
    // textAlign is set where it is drawn: which word means the right edge
    // depends on the layout's direction (foreignText.ownSideAlign).
    writingDirection: 'rtl',
    ...arabicTextStyle('quran'),
  },
  // The page-font āyah lays itself out in lines; the air the text had.
  ayahGlyphs: { paddingVertical: SPACING.xs },
  tafsirPassageHead: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '500',
    marginBottom: SPACING.xs,
  },
  ayahTranslation: { fontSize: TYPE.callout.fontSize, lineHeight: 22 },
  // A prompt rather than a placeholder; and upright, since Arabic has no italic to slant into.
  maskedUpright: { fontStyle: 'normal' },
  masked: {
    fontSize: TYPE.callout.fontSize,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: SPACING.md,
  },
  skeleton: { height: 14, borderRadius: RADIUS.sm, opacity: 0.5, marginTop: SPACING.xs },
  comingSoon: { padding: SPACING.xl, borderRadius: RADIUS.md, alignItems: 'center', gap: SPACING.sm, marginTop: SPACING.md },
  comingSoonText: { fontSize: TYPE.callout.fontSize, textAlign: 'center', fontWeight: '400' },
});



/**
 * Ayah action sheet — QR-8/9/12, unified in v2.7.28.
 *
 * Bottom sheet shown on long-pressing an ayah (mushaf page or
 * translation card). ONE panel for everything about the ayah:
 *
 *   • translation peek + real tafsir (on-demand, cached offline),
 *   • bookmark (five colors), star, khatmah "I am here" pin,
 *   • play from here / repeat / share (text or image card),
 *   • the full recitation controls (reciter, download, speed,
 *     memorization, range player) — the header "Recitation" button
 *     opens this same sheet scrolled straight to this section.
 */
import { NO_TEXT_SELECTION } from '../noTextSelection';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { NavigationContext, StackActions } from '@react-navigation/native';
import {
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  type ColorValue,
  type ScrollViewInstance,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useAppPalette } from '../../hooks/useAppPalette';
import { TYPE, arabicTextStyle } from '../../theme/typography';
import { READING_BASE } from '../../theme/readingText';
import { useReadingText } from '../../hooks/useReadingText';
import { TextSizeStepper } from '../../components/ui';
import { hafsTafsir, hafsTranslation } from '../ayahPassages';
import { bundledSurahArabic, findSurah, loadSurah } from '../quran';
import { resolveRiwayah, riwayahById, riwayahTextFontFamily } from '../riwayat';
import { meaningSpan } from '../riwayahAudio';
import { riwayahAyahText } from '../riwayahData';
import {
  findTranslationEdition,
  QURAN_TRANSLATIONS,
  translationEditionStats,
  translationSizeLabel,
  TRANSLATION_SURAHS,
} from '../translations';
import { EditionPicker } from './EditionPicker';
import { useActiveEdition } from '../useActiveEdition';
import {
  useQuranState,
  setQuranPrefs,
  updateHifz,
  BOOKMARK_COLORS,
  KHATMAH_COLOR,
  READING_COLOR,
} from '../quranState';
import type {
  AyahSheetPanel,
  BookmarkColor,
  QuranBookmark,
} from '../quranTypes';
import { activeKhatmah } from '../khatmahProgress';
import { dayOf, HIFZ_COLOR, hifzInk, markRange, markSurah, markUpTo, portionAt, rangeEndingAt, unmarkFrom } from '../hifz';
import { clearDrillOffer, useLastDrill } from '../hifzDrill';
import { hifzAyahsName, hifzDueLabel, hifzPortionName } from '../hifzLabels';
import { ayahCount, ayahIndexOf } from '../ayahIndex';
import { khatmahPageInWindow } from '../khatmahSchedule';
import { clearKhatmahPosition, setKhatmahPosition } from '../khatmahActions';
import {
  addBookmark,
  findBookmark,
  isStarred,
  removeBookmark,
  setBookmarkFollows,
  setReadingPosition,
  toggleStar,
} from '../readerMarks';
import { activeReaderMode } from '../readerMode';
import {
  resolveTafsirEdition,
  TAFSIR_EDITIONS,
  TAFSIR_SURAHS,
  tafsirEditionStats,
  tafsirNameInSentence,
  tafsirSizeLabel,
} from '../tafsir';
import {
  hasWordMeanings,
  wordMeaningsFor,
  type WordMeaning,
} from '../wordMeanings';
import {
  quranDownloadState,
  queueQuranDownload,
  subscribeQuranDownload,
} from '../quranDownloadManager';
import { RecitationControls, type AyahRange } from '../audio/RecitationControls';
import { startRangePick, takeRangePick } from '../audio/rangePick';
import { ShareAyahModal } from './ShareAyahModal';
import { DAILY_CARDS, PICTURE_SHARING } from '../../config/features';
import { readerAyahCardSubject } from '../../daily/entry';
import { ShareAyahRangeSheet } from './ShareAyahRangeSheet';
import {
  speakWord,
  TajweedAyahSection,
  WarshTajweedAyah,
} from '../tajweed/TajweedAyahSection';
import { riwayahHasTajweed } from '../tajweed/rules';
import { TajweedAyahGlyphs } from '../tajweed/TajweedAyahGlyphs';
import { useWordStudy } from '../wordStudy/useWordStudy';
import { WordCard } from '../wordStudy/WordCard';
import { WordsPanel } from '../wordStudy/WordsPanel';
import { adjacentAyah, findPageForAyah } from '../pages';
import Svg, { Path } from 'react-native-svg';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';

/** The page font's size for the āyah at the top of the sheet, dp — the
 *  same as the Tajweed section's, so the two read as one face. */
const AYAH_GLYPH_SIZE = 30;
import {
  CloseIcon,
  HifzIcon,
  QuranBookIcon,
  ShareIcon,
  StarIcon,
} from '../../theme/icons';
import {
  ayahShareText,
  ayahWithTafsirShareText,
  tafsirShareText,
} from '../../share/shareText';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { SectionHead } from '../../components/controls';
import { ChoiceSheet } from '../../components/ui/ChoiceSheet';
import { MODAL_ORIENTATIONS } from '../../components/modalOrientations';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVerticalBar } from '../../native/VerticalBar';
import { RADIUS, SPACING } from '../../theme/tokens';
import { tajweedColoursShown } from '../tajweed/tajweedSupport';
import { TransliterationLine } from '../TransliterationLine';
import { TransliterationSwitch } from '../TransliterationSwitch';
import {
  resolveTransliteration,
  transliterationFits,
  useAyahTransliteration,
} from '../transliteration';
import { IS_WEB_APP } from '../../config/webApp';
import { useSheetSides } from '../../responsive/sheetSides';
import { drawableText } from '../maddaWajibFallback';
import { useRenderClock } from '../../hooks/useRenderClock';
import { useModalSheetCap } from '../../hooks/useModalSheetCap';

/** The sheet's own padding, before the safe-area insets are added to it. */
const SHEET_H_PADDING = 18;
const SHEET_BOTTOM_PADDING = 26;

/** Clamp heights, and the text lengths past which a toggle is worth showing. */
const TRANSLATION_CLAMP_LINES = 5;
const TAFSIR_CLAMP_LINES = 8;
const LONG_TRANSLATION = 260;
const LONG_TAFSIR = 420;

type Props = {
  /**
   * Memorise from this āyah, by ear (recite/memorise.tsx): offered where the
   * reader can drive it — the āyah-by-āyah view, with listening available.
   */
  onMemorise?: (surah: number, ayah: number) => void;
  visible: boolean;
  onClose: () => void;
  surah: number;
  ayah: number;
  page: number;
  /**
   * The word tapped on the page, by its position in the āyah. The sheet
   * opens on it — its word card showing — only when the reader keeps the
   * Words tab open: a tap on the page still means the āyah, and the card is
   * for someone already studying words (docs/quran-word-study-plan.md §5.2).
   */
  word?: number;
  /** The reader picked `word` itself (the word reader's chip): open on it whatever the tab. */
  wordAsked?: boolean;
  /** Open pre-scrolled to the recitation section (header button). */
  scrollToAudio?: boolean;
  /**
   * Offer "Hide while reviewing". Only the translation view reads it —
   * it masks the Arabic or the translation of each ayah card until
   * tapped — so the mushaf, which has neither card nor translation,
   * leaves it out rather than show a setting that changes nothing there.
   */
  showHideForReview?: boolean;
};

/**
 * The inside of a pin button: the trail's icon in its colour, what the
 * pin is, and the action a tap takes — a filled pill to set it, a quiet
 * one (✓, or Remove) once it is here.
 */
function PinFace({
  color,
  textColor,
  active,
  label,
  action,
  icon = 'book',
  ink,
}: {
  color: string;
  textColor: ColorValue;
  active: boolean;
  label: string;
  action: string;
  /** The trail's mark: the book for the reading and khatmah pins, the heart-over-book for hifz. */
  icon?: 'book' | 'hifz';
  /** The colour for the outlined action once set, where `color` is too dark to read on the page. */
  ink?: string;
}) {
  const Icon = icon === 'hifz' ? HifzIcon : QuranBookIcon;
  return (
    <>
      <View
        style={[
          styles.pinIcon,
          { backgroundColor: active ? color : `${color}33` },
        ]}
      >
        <Icon color={active ? '#fff' : color} size={15} />
      </View>
      <Text style={[styles.pinLabel, { color: textColor }]}>{label}</Text>
      <View
        style={[
          styles.pinAction,
          active
            ? { borderWidth: 1, borderColor: ink ?? color }
            : { backgroundColor: color },
        ]}
      >
        <Text
          style={[styles.pinActionText, { color: active ? (ink ?? color) : '#fff' }]}
        >
          {action}
        </Text>
      </View>
    </>
  );
}

/**
 * ‹ or › for stepping between ayahs: a drawn path, so the layout's
 * mirroring does not turn it — the caller picks the direction.
 */
function StepChevron({ color, back }: { color: ColorValue; back: boolean }) {
  return (
    <Svg
      width={20}
      height={20}
      viewBox="0 0 20 20"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Path
        d={back ? 'M12.5 4 6.5 10l6 6' : 'M7.5 4l6 6-6 6'}
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}


export function AyahActionSheet({
  onMemorise,
  visible,
  onClose,
  surah: openedSurah,
  ayah: openedAyah,
  page: openedPage,
  word: openedWord,
  wordAsked: openedWordAsked = false,
  scrollToAudio,
  showHideForReview = false,
}: Props) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — resolveRiwayah() (pageCache); adjacentAyah() (pageCache); riwayahTextFontFamily() (fontCache); hifzSurahName() (i18n.language  [src/i18n/index.ts)
  // (tools/compiler-impure.js; babel.reactCompiler.js has why that matters).
  'use no memo';
  // The time as of this render, as a value the React Compiler sees change
  // (hooks/useRenderClock.ts): the clock read here directly is kept stale.
  const clock = useRenderClock();
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const sides = useSheetSides();
  const readingText = useReadingText();
  const keyboardInset = useKeyboardInset();
  const insets = useSafeAreaInsets();
  // The larger of the two, on both — see the sheet's note.
  const sideInset = Math.max(insets.left, insets.right);
  // Beside an iPhone's vertical bar the sheet clears the bar on its side
  // only: centred on the window, it lost the bar's width on BOTH sides
  // and the āyah sat in a narrow column for no reason.
  const vbar = useVerticalBar();
  const { settings, updateSettings } = usePrayerSettings('language', 'quranReadingMode', 'quranVerseByVerseEnabled');
  const edition = useActiveEdition();
  const state = useQuranState();
  const rtl = useLayoutRtl();
  // The navigator the sheet's reader is in; none where the sheet is drawn
  // alone (a test), and then the card's root line is not a button.
  const navigation = useContext(NavigationContext);

  /**
   * THE AYAH ON SHOW, which ‹ › can move away from the one the sheet was
   * opened on. Everything below reads `surah`, `ayah` and `page` and
   * reloads when they change, so stepping is the same as reopening on the
   * next ayah: its text, translation, tafsir, marks and audio.
   *
   * A step is kept against the ayah it started from (`from`), so a sheet
   * opened on another ayah shows that one, not where the last walk ended;
   * closing the sheet forgets it.
   */
  const openedKey = `${openedSurah}:${openedAyah}:${openedPage}`;
  const [stepped, setStepped] = useState<{
    from: string;
    surah: number;
    ayah: number;
    page: number;
  } | null>(null);
  const at =
    stepped && stepped.from === openedKey
      ? stepped
      : { surah: openedSurah, ayah: openedAyah, page: openedPage };
  const { surah, ayah, page } = at;

  const [arabicLoaded, setArabic] = useState<string>('');
  /** The "as text or as a card" question — see `share` below. */
  const [formatPicker, setFormatPicker] = useState(false);
  const [shareCardVisible, setShareCardVisible] = useState(false);
  /** Several ayahs from this one on — see `ShareAyahRangeSheet`. */
  const [rangeVisible, setRangeVisible] = useState(false);

  // ── Tafsir (v2.7.28; persisted v2.8) ────────────────────────────────
  // The chosen edition is derived from the persisted quran pref so it sticks
  // across sheet reopens and stays in sync with the Settings selector — it
  // used to live in ephemeral component state, which reverted to the default
  // on every remount.
  // ALL shipped tafsir editions (v2.7.40) — matches the companion-text
  // selector so a pick made anywhere is offered everywhere.
  const tafsirEditions = TAFSIR_EDITIONS;
  /**
   * TRANSLATION · TAFSIR · TAJWĪD — tabs, one text at a time, or none.
   *
   * None to begin with; the reader's pick is kept in the prefs, so the
   * tafsir someone opened on one āyah is open on the next, and tomorrow.
   * Tapping the open tab again puts the text away. Tajwīd is offered only
   * where the muṣḥaf has it; a remembered tajwīd tab in a recitation
   * without it shows nothing.
   */
  // THE MUṢḤAF ON SCREEN, NOT THE PREFERENCE. A stored riwayah this device
  // cannot draw (its text not downloaded, or removed in Manage downloads)
  // is read as Ḥafṣ by the reader — `resolveRiwayah` — and the sheet must
  // read it the same way: judged by the raw preference it set a Ḥafṣ āyah
  // in plain Unicode under tajwīd-coloured page fonts, and its Tajweed
  // tab looked for Warsh's rules and found none.
  const shownRiwayah = resolveRiwayah(state.prefs.riwayah);
  // The Ḥafṣ āyahs whose translation, tafsir and word meanings are this
  // āyah's — not "the reader's n" in another count (`meaningSpan`).
  const [hafsFrom, hafsTo] = meaningSpan(shownRiwayah, surah, ayah);
  /**
   * THE ĀYAH'S TEXT ON THE FIRST FRAME, WHERE IT IS ALREADY IN MEMORY.
   *
   * It was state filled by an effect, so the sheet always opened without
   * its āyah and grew when the text arrived a frame or more later — and
   * emptied and refilled on every step to the next āyah. A riwayah's own
   * text and a surah the reader has open are both held in memory and can
   * be read here, while rendering. The effect below still loads a surah
   * that is not.
   */
  const arabicHeld = useMemo(
    () =>
      visible
        ? riwayahAyahText(shownRiwayah, surah, ayah) ?? bundledSurahArabic(surah)?.[ayah - 1] ?? ''
        : '',
    [visible, shownRiwayah, surah, ayah],
  );
  const arabic = arabicHeld || arabicLoaded;
  // The sheet's height limit, as a number that holds still (the hook has the why).
  const cap = useModalSheetCap(0.82, visible);
  const prevAyah = adjacentAyah(surah, ayah, -1, shownRiwayah);
  const nextAyah = adjacentAyah(surah, ayah, 1, shownRiwayah);
  const stepTo = (to: { surah: number; ayah: number } | null) => {
    if (!to) return;
    setStepped({
      from: openedKey,
      ...to,
      page: findPageForAyah(to.surah, to.ayah, shownRiwayah),
    });
    // The new ayah starts at its top, not where the last one was scrolled.
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const tajweedOffered = riwayahHasTajweed(shownRiwayah);
  const ownFont = riwayahTextFontFamily(shownRiwayah);
  /**
   * WORD STUDY — Ḥafṣ in the page fonts only: the corpus's words are Ḥafṣ's
   * words, counted as the Madinah layout counts them. Not in the browser
   * (no storage for the set). docs/quran-word-study-plan.md §5.
   */
  const wordStudyOffered =
    !IS_WEB_APP && shownRiwayah === 'hafs' && riwayahById(shownRiwayah).render === 'glyph';
  const panel =
    (state.prefs.ayahSheetPanel === 'tajweed' && !tajweedOffered) ||
    (state.prefs.ayahSheetPanel === 'words' && !wordStudyOffered)
      ? 'none'
      : state.prefs.ayahSheetPanel;
  const study = useWordStudy(surah, ayah);
  const studyReady = wordStudyOffered && study.state === 'ready';
  /** The word the card shows, by its position in the āyah; none until one is tapped. */
  const [studyWord, setStudyWord] = useState<number | null>(null);
  /**
   * Whether the card is expanded — kept for the sitting, so a reader going
   * through the words of a grammar does not reopen it each time. Arabic
   * readers get it open: their first line is the root, not a meaning.
   */
  const [studyOpen, setStudyOpen] = useState(() => i18n.language === 'ar');
  const studyRecord = studyReady && studyWord != null ? study.words[studyWord - 1] ?? null : null;
  const choosePanel = (next: AyahSheetPanel) =>
    setQuranPrefs({ ayahSheetPanel: panel === next ? 'none' : next });
  const tafsirOpen = panel === 'tafsir';
  const tafsirEdition = resolveTafsirEdition(
    state.prefs.tafsirEditionId,
    settings.language,
  );
  const setTafsirEdition = (ed: { id: string }) =>
    setQuranPrefs({ tafsirEditionId: ed.id });
  const [tafsirText, setTafsirText] = useState<string | null>(null);
  const [tafsirLoading, setTafsirLoading] = useState(false);
  /**
   * "Show more" state for the two long-form texts in the sheet (v2.8.4).
   *
   * A tafsir entry runs to several hundred words. Rendered whole it pushed
   * the recitation controls — reciter, speed, the range player — off the
   * bottom of the sheet, so the panel read as a tafsir reader with the audio
   * section buried. Both texts are clamped to a few lines with an expand
   * toggle, and BOTH toggles reset on every open: an expansion is a decision
   * about the ayah in front of you, not a mode to be inherited by the next
   * one.
   */
  const [tafsirExpanded, setTafsirExpanded] = useState(false);
  /**
   * The harder words of this ayah and their Arabic meanings (QuranEnc.com),
   * offered under an ARABIC tafsir only. Collapsed until the reader asks;
   * like the other expansions it resets on every ayah.
   */
  const [wordMeanings, setWordMeanings] = useState<WordMeaning[]>([]);
  /** Is the set on this device? Unknown (null) until the disk has answered. */
  const [wordMeaningsHere, setWordMeaningsHere] = useState<boolean | null>(
    null,
  );
  const [wordMeaningsOpen, setWordMeaningsOpen] = useState(false);
  const wordMeaningsOffered = tafsirOpen && tafsirEdition.locale === 'ar';
  /**
   * The set is a download the manager owns (`kind: 'wordMeanings'`), read
   * from disk here — nothing in this sheet fetches it. The sheet only needs
   * to know when that download is running (to say so) and when it ends (to
   * look again).
   */
  const [dl, setDl] = useState(quranDownloadState);
  useEffect(() => subscribeQuranDownload(setDl), []);
  const wordMeaningsDownloading = dl.running?.kind === 'wordMeanings';
  /**
   * Is the selected tafsir edition on this device in full? Unknown (null)
   * until the disk has answered. An edition that is not is still READ — an
   * ayah at a time, cached as it goes — so this only decides whether to
   * offer the whole thing (`kind: 'tafsir'`, run by the download manager).
   */
  const [tafsirWhole, setTafsirWhole] = useState<boolean | null>(null);
  const tafsirDownloading =
    dl.running?.kind === 'tafsir' && dl.running.editionId === tafsirEdition.id;
  useEffect(() => {
    if (!visible || !tafsirOpen || tafsirDownloading) return;
    let cancelled = false;
    setTafsirWhole(null);
    void tafsirEditionStats(tafsirEdition.id).then(stats => {
      if (!cancelled) setTafsirWhole(stats.surahs >= TAFSIR_SURAHS);
    });
    return () => {
      cancelled = true;
    };
    // The run ending flips `tafsirDownloading` back — look again.
  }, [visible, tafsirOpen, tafsirEdition.id, tafsirDownloading]);
  const wordMeaningsPct =
    dl.progress.total > 0
      ? Math.round((dl.progress.done / dl.progress.total) * 100)
      : 0;
  const [translationExpanded, setTranslationExpanded] = useState(false);

  const translationOpen = panel === 'translation';
  /**
   * The same question of a translation that is a download rather than an
   * asset (2026-11): on this device in full, or read an ayah at a time?
   * Null while the disk is answering, and always null for a bundled
   * edition, which is never offered.
   */
  const translationEditionDef = findTranslationEdition(edition);
  const translationFetched = !!translationEditionDef?.source;
  const [translationWhole, setTranslationWhole] = useState<boolean | null>(null);
  const translationDownloading =
    dl.running?.kind === 'translation' && dl.running.editionId === edition;
  useEffect(() => {
    if (!visible || !translationOpen || !translationFetched || translationDownloading) return;
    let cancelled = false;
    setTranslationWhole(null);
    void translationEditionStats(edition).then(stats => {
      if (!cancelled) setTranslationWhole(stats.surahs >= TRANSLATION_SURAHS);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, translationOpen, translationFetched, edition, translationDownloading]);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const audioSectionY = useRef(0);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setArabic('');
    setTafsirText(null);
    setTafsirExpanded(false);
    setTranslationExpanded(false);
    // A selected word belongs to its āyah.
    setStudyWord(null);
    /**
     * THE AYAH THIS READER IS LOOKING AT, IN THE RASM THEY ARE READING.
     *
     * `loadSurah` is the bundled Ḥafṣ text and only ever that, so a Warsh
     * reader who tapped a word on a Warsh page got the Ḥafṣ wording back
     * — on screen, and in everything the sheet hands on from it: copy,
     * share, the share card. Reported in #46.
     *
     * A second riwayah is installed with its own ayah text (that is what
     * makes it a `unicode` riwayah at all, and it is the same table the
     * page itself is drawn from), so the sheet asks it first and falls
     * back to the bundled text only when this riwayah has none — an
     * `image` riwayah, or a dataset still being hydrated.
     */
    const own = riwayahAyahText(
      resolveRiwayah(state.prefs.riwayah),
      surah,
      ayah,
    );
    if (own) {
      setArabic(own);
      return () => {
        cancelled = true;
      };
    }
    void loadSurah(surah).then(loaded => {
      if (cancelled || !loaded) return;
      setArabic(loaded.arabic[ayah - 1] ?? '');
    });
    return () => {
      cancelled = true;
    };
  }, [visible, surah, ayah, state.prefs.riwayah]);
  /**
   * The word tapped on the page, selected — with the Words tab open only,
   * and only on the āyah it belongs to: stepping to the next āyah does not
   * carry its position over. After the reset below, which clears a word on
   * every āyah and every opening; the set may answer a moment later, so
   * readiness is a dependency too.
   */
  useEffect(() => {
    if (!visible || openedWord == null || !(panel === 'words' || openedWordAsked) || !studyReady) return;
    if (surah !== openedSurah || ayah !== openedAyah) return;
    setStudyWord(openedWord);
  }, [visible, openedWord, openedWordAsked, panel, studyReady, surah, ayah, openedSurah, openedAyah]);

  // The share card is a <Modal> NESTED inside this sheet's <Modal>. If the
  // sheet is hidden (or torn down) while the card is still flagged visible,
  // the inner modal window is orphaned above the app and eats every touch —
  // the same failure the reader's dismiss guard exists to prevent. Latch it
  // off as soon as the sheet stops being shown.
  useEffect(() => {
    if (!visible) {
      setShareCardVisible(false);
      setRangeVisible(false);
      setFormatPicker(false);
      // A walk with ‹ › ends with the sheet: reopened, it shows the ayah it
      // is opened on (see `stepped`).
      setStepped(null);
    }
  }, [visible]);

  // A range's end was being picked on the page (rangePick.ts) and this is
  // the ayah tapped: the sheet opens on Play with the range filled in.
  const [pickedRange, setPickedRange] = useState<AyahRange | null>(null);
  /** A range picked on the page to be marked as memorised (#157): offered until it is marked or the sheet closes. */
  const [hifzPick, setHifzPick] = useState<AyahRange | null>(null);
  useEffect(() => {
    if (!visible) {
      setPickedRange(null);
      setHifzPick(null);
      return;
    }
    const picked = takeRangePick(openedSurah, openedAyah);
    if (!picked) return;
    // Picked to be marked as memorised, not played: the Hifz rows offer it.
    if (picked.purpose === 'hifz') setHifzPick({ from: picked.from, to: picked.to });
    else setPickedRange({ from: picked.from, to: picked.to });
  }, [visible, openedSurah, openedAyah]);

  // Scroll to the recitation section when opened from the header button.
  useEffect(() => {
    if (!visible || !(scrollToAudio || pickedRange)) return;
    const timer = setTimeout(() => {
      scrollRef.current?.scrollTo({ y: audioSectionY.current, animated: true });
    }, 250);
    return () => clearTimeout(timer);
  }, [visible, scrollToAudio, pickedRange]);

  useEffect(() => {
    if (!visible || !tafsirOpen) return;
    let cancelled = false;
    setTafsirLoading(true);
    setTafsirText(null);
    setTafsirExpanded(false);
    void hafsTafsir(tafsirEdition.id, surah, hafsFrom, hafsTo).then(text => {
      if (cancelled) return;
      setTafsirLoading(false);
      setTafsirText(text);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, tafsirOpen, tafsirEdition.id, surah, hafsFrom, hafsTo]);

  useEffect(() => {
    setWordMeaningsOpen(false);
    setWordMeanings([]);
    if (!visible || !wordMeaningsOffered || wordMeaningsDownloading) return;
    let cancelled = false;
    void (async () => {
      const here = await hasWordMeanings(surah);
      const list: Awaited<ReturnType<typeof wordMeaningsFor>> = [];
      if (here) {
        for (let a = hafsFrom; a <= hafsTo; a++) list.push(...(await wordMeaningsFor(surah, a)));
      }
      if (cancelled) return;
      setWordMeaningsHere(here);
      setWordMeanings(list);
    })();
    return () => {
      cancelled = true;
    };
    // `wordMeaningsDownloading` flips to false when the run ends — look again.
  }, [visible, wordMeaningsOffered, wordMeaningsDownloading, surah, hafsFrom, hafsTo]);

  const meta = findSurah(surah);
  /**
   * The translation, fetched rather than read.
   *
   * It used to be a synchronous call in the render body, which worked
   * only because the whole edition sat in the JS bundle and Metro's
   * require cache kept it alive after the first ayah. The editions have
   * moved off the bundle, so this is a read now — and a read cannot
   * happen during a render.
   *
   * Empty until it arrives, which is the same thing this sheet already
   * does for the tafsir above. The one place an empty string must not
   * escape is the share text below, which fetches it again rather than
   * trusting this — see `shareText`.
   */
  // The ayah in Latin letters, where the reader asked for it and the
  // Arabic above is a Ḥafṣ text (`transliteration.ts`).
  const transliteration = useAyahTransliteration(
    visible && state.prefs.transliteration === true && transliterationFits(shownRiwayah),
    resolveTransliteration(state.prefs.transliterationStyle, settings.language),
    surah,
    ayah,
  );
  const [translation, setTranslation] = useState('');
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setTranslation('');
    hafsTranslation(edition, surah, hafsFrom, hafsTo)
      .then(text => {
        if (!cancelled) setTranslation(text);
      })
      .catch(() => {
        if (!cancelled) setTranslation('');
      });
    return () => {
      cancelled = true;
    };
  }, [visible, edition, surah, hafsFrom, hafsTo]);
  const starred = isStarred(state, surah, ayah);
  const bookmark = findBookmark(state, surah, ayah);
  // The colours already on OTHER ayahs — one bookmark each (`addBookmark`).
  const coloursInUse = useMemo(() => {
    const m = new Map<BookmarkColor, QuranBookmark>();
    // With colours free to repeat there is nothing a tap would move.
    if (state.prefs.bookmarkColourReuse) return m;
    for (const b of state.bookmarks) {
      if (b.surah === surah && b.ayah === ayah) continue;
      m.set(b.color, b);
    }
    return m;
  }, [state.bookmarks, state.prefs.bookmarkColourReuse, surah, ayah]);
  const plan = activeKhatmah(state);
  const isKhatmahHere =
    plan?.position?.surah === surah && plan?.position?.ayah === ayah;
  // The muṣḥaf on screen: which portion a page belongs to is a question
  // about THIS print's pagination, not the default one's.
  const riwayah = resolveRiwayah(state.prefs.riwayah);
  // Hifz (#121): the portion this ayah sits in, if it is known by heart.
  const hifzToday = dayOf(clock);
  const hifzHere = state.hifz ? portionAt(state.hifz, surah, ayah) : undefined;
  const hifzHereLabel = hifzHere
    ? t('hifz.sheetKnown', {
        defaultValue: 'By heart · {{when}}',
        when: `${hifzPortionName(hifzHere, t, i18n.language)} · ${hifzDueLabel(hifzHere, hifzToday, t)}`,
      })
    : '';
  /**
   * The ranges of this surah, opened from this ayah (#157), with the range
   * the ayah most likely ends in the fields (`rangeEndingAt`). A stretch
   * marked from the reader is one being learned: "newly memorised".
   *
   * ON THE HIFZ PAGE, NOT OVER THIS SHEET — tried twice. The ranges are a
   * dialog with two text fields, and as a modal inside this sheet's modal,
   * on Android, touches land about a keyboard's lift away from what is
   * drawn while the keyboard is up: a press on "Add", as long as a
   * finger's, put the caret in the "To" field above it and added nothing
   * (emulator, release build, 2026-12-11). One modal with fields in it
   * has no such fault. So the sheet closes and the page is pushed with the
   * surah's ranges open — pushed, as a root's page is, so Back is the
   * reader. What keeps the reader in place is the row above this one:
   * "Memorised from here to…", which needs no fields at all.
   */
  const openHifzRanges = navigation
    ? () => {
        const ranges = { surah, ...rangeEndingAt(state.hifz ?? { portions: [] }, surah, ayah), as: 'learning' as const };
        onClose();
        navigation.dispatch(StackActions.push('Hifz', { ranges }));
      }
    : null;
  const drill = useLastDrill();
  const drillLabel = drill
    ? t('hifz.drilled', {
        defaultValue: 'Drilled {{range}} — memorised',
        range: hifzAyahsName(drill.surah, drill.from, drill.to, t, i18n.language),
      })
    : '';
  // The other trail's marker (#41): pinned here, or recorded here by
  // reading — either way "Continue reading" already leads to this ayah.
  const isReadingHere =
    state.lastRead?.surah === surah && state.lastRead?.ayah === ayah;
  const reference = `${meta?.romanized ?? ''} ${surah}:${ayah}`;

  /**
   * Share is ONE action with two formats, not two actions.
   *
   * "Share" and "Share as image" sat as equal siblings, so a row of four
   * read as four choices when it was really three plus a format. The
   * format question is asked only once the reader has said they want to
   * share.
   *
   * IN THIS APP'S OWN SHEET. It used to ask with the platform's dialog — an action sheet on iOS, `Alert.alert` on Android
   * — and on Android that is a white Material box with two blue words
   * and a band of empty space where the message would be, which is not
   * what anything else here looks like. The dua share had the same fault
   * and the same fix (#47); `ChoiceSheet` is the furniture both use, and
   * the room it has is what lets each format say what it actually
   * produces.
   */
  const share = () => setFormatPicker(true);

  const shareText = async () => {
    // Fetch rather than read the state, in the one case where an empty
    // string would be shipped somewhere it cannot be corrected. The
    // sheet can show a blank line for the instant before the translation
    // lands; a message sent to somebody else with the translation
    // missing is a different kind of wrong. Resolves immediately once it
    // is in the cache, which by this point it almost always is.
    const text =
      translation ||
      (await hafsTranslation(edition, surah, hafsFrom, hafsTo).catch(() => ''));
    try {
      await Share.share({
        message: ayahShareText({ arabic, translation: text, reference }),
      });
    } catch {
      /* user cancelled */
    }
  };

  /**
   * The passage, not the ayah — issue #24.
   *
   * Its own action rather than a third option on the share above, which
   * is deliberately "one action with two FORMATS". Tafsir is not another
   * format of the ayah; it is a different text, by a different author,
   * that happens to be shown underneath. It shares from where it is read.
   *
   * `tafsirShareText` will not build a body without naming both the
   * edition and the ayah: a paragraph of Ibn Kathir arriving as an
   * anonymous explanation of a verse is exactly the shape of an unsourced
   * religious claim.
   */
  const shareTafsir = async () => {
    if (!tafsirText) return;
    try {
      await Share.share({
        message: tafsirShareText({
          text: tafsirText,
          edition: tafsirEdition.label,
          reference,
        }),
      });
    } catch {
      /* user cancelled */
    }
  };

  /**
   * The ayah with its commentary, instead of its translation.
   *
   * The third format, and the one that needed a decision: the passage is
   * NOT always in hand. The tafsir section starts closed, so most of the
   * time nothing has been fetched for this ayah yet, and a share that
   * quietly sent an ayah with an empty explanation under it would be
   * worse than one that did nothing.
   *
   * So it fetches, with the same loader the section uses — and when
   * nothing comes back (no network, no cached passage), it opens the
   * Tafsir section rather than failing silently. The reader then sees
   * the loader, and its own empty state, in the place that owns it.
   */
  const shareWithTafsir = async () => {
    const text =
      tafsirText ??
      (await hafsTafsir(tafsirEdition.id, surah, hafsFrom, hafsTo).catch(() => null));
    if (!text) {
      setQuranPrefs({ ayahSheetPanel: 'tafsir' });
      return;
    }
    try {
      await Share.share({
        message: ayahWithTafsirShareText({
          arabic,
          tafsir: text,
          edition: tafsirEdition.label,
          reference,
        }),
      });
    } catch {
      /* user cancelled */
    }
  };

  /** "Show more / Show less" link under a clamped block. */
  const moreToggle = (expanded: boolean, onToggle: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      hitSlop={6}
      onPress={onToggle}
    >
      <Text style={[styles.moreLink, { color: palette.accentSolid }]}>
        {expanded
          ? t('quran.showLess', 'Show less')
          : t('quran.showMore', 'Show more')}
      </Text>
    </Pressable>
  );

  return (
    <Modal
      visible={visible}
      transparent
      // Landscape too, or the muṣḥaf on its side cannot open this
      // at all — see MODAL_ORIENTATIONS.
      supportedOrientations={MODAL_ORIENTATIONS}
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: palette.overlay }]}
        accessibilityLabel={t('common.close', 'Close')}
        onPress={onClose}
        // The Modal's own box, edge to edge: what the sheet's limit is a part of.
        onLayout={cap.onContainerLayout}
      />
      <View
        testID="ayah-sheet"
        style={[
          styles.sheet,
          // Not '82%': on Android the Modal's box changes size after the
          // sheet is up, and a percentage followed it (useModalSheetCap).
          { maxHeight: cap.maxHeight },
          // On a wide Android screen, a phone's width in the middle — or one
          // page of a foldable held as a book (`sheetSides.ts`).
          sides,
          // A Modal on Android does not resize for the keyboard, and the
          // recitation controls inside this sheet carry a field. See
          // useKeyboardInset.
          keyboardInset > 0 ? { bottom: keyboardInset } : null,
          {
            backgroundColor: palette.card,
            /**
             * THE ISLAND IS ON THE SIDE IN LANDSCAPE, and it is over this
             * sheet, not beside it.
             *
             * The muṣḥaf is the one screen that turns, and turned on its
             * side an iPhone puts the cutout at one end of the LONG edge —
             * directly on top of the āyah, its translation, and whichever
             * control happened to be under it. The sheet is edge to edge
             * by design, so it takes the insets on itself.
             *
             * Symmetrically, on the larger of the two: the sheet is a
             * centred column of text, and shifting it off centre to dodge
             * a cutout on one side looks like a mistake rather than a
             * clearance.
             */
            // Beside a vertical bar the sheet already stops at the bar
            // (`sides` above), so that side keeps only the sheet's margin.
            ...(vbar
              ? {
                  paddingLeft: // rtl-safe: the vertical bar is on a physical side
                    SHEET_H_PADDING + (vbar.side === 'left' ? 0 : insets.left),
                  paddingRight: // rtl-safe: the vertical bar is on a physical side
                    SHEET_H_PADDING + (vbar.side === 'right' ? 0 : insets.right),
                }
              : {
                  paddingStart: SHEET_H_PADDING + sideInset,
                  paddingEnd: SHEET_H_PADDING + sideInset,
                }),
          },
        ]}
      >
        <View style={styles.headerRow}>
          <Text
            style={[styles.reference, { color: palette.muted }]}
            numberOfLines={1}
            // Read out when a step (below) changes it, so the new ayah is
            // announced.
            accessibilityLiveRegion="polite"
          >
            {reference}
          </Text>
          {/* Share and star: the two things done to the āyah as a whole.
              Share asks for a format afterwards. */}
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(
                'quran.shareChoiceA11y',
                'Share — opens a choice of text or image card',
              )}
              hitSlop={6}
              style={styles.headerBtn}
              onPress={share}
            >
              <ShareIcon size={HEADER_ICON} color={palette.muted} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                starred
                  ? t('quran.unstar', 'Remove star')
                  : t('quran.star', 'Star this ayah')
              }
              hitSlop={6}
              style={styles.headerBtn}
              onPress={() => toggleStar(surah, ayah)}
            >
              <StarIcon
                size={HEADER_ICON}
                filled={starred}
                color={starred ? palette.accentSolid : palette.muted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close', 'Close')}
              hitSlop={6}
              style={styles.headerBtn}
              onPress={onClose}
            >
              <CloseIcon size={HEADER_ICON} color={palette.muted} />
            </Pressable>
          </View>
        </View>

        {/* No `automaticallyAdjustKeyboardInsets` here: the sheet itself
            lifts by the keyboard's height, on both platforms, so this
            scroller never intersects the keyboard to begin with. The prop
            would be an iOS-only no-op sitting where a reader would take
            it for the fix. */}
        {/* The bottom inset is the SCROLLER's, not the sheet's: on the
            sheet it was a band of empty card under the scroller, a lip
            that cut the content off above the screen's edge and looked
            like the end of it. In the content, the list runs to the edge
            and the last control still clears the home indicator. */}
        <ScrollView
          ref={scrollRef}
          style={styles.body}
          bounces={false}
          contentContainerStyle={{
            paddingBottom: SHEET_BOTTOM_PADDING + insets.bottom,
          }}
        >
          {/* THE ĀYAH IN THE MUṢḤAF'S OWN FACE. It was set in the app's
              Arabic text font, which is not the face the reader had just
              been looking at: the sheet opened on a word and showed it in
              different letters. On a page-font riwayah the āyah is drawn
              from the same page fonts, word for word — plain ink, or the
              tajwīd colours when they are on, whichever the page is in.
              A `unicode` riwayah (Warsh) has no page fonts and keeps the
              text. The text is still what is shared and copied.
              Warsh's text is tinted here too when its muṣḥaf is.
              The Tajweed tab draws its own tinted copy only when this one
              is plain — the colours off — so a coloured āyah is never
              shown twice. With the tab open a tapped word is read out. */}
          {/* Not waiting on `arabic`: this is drawn from the page's own
              glyphs by surah and āyah, and the text is only what is copied
              and shared. Waiting made the sheet open short and grow. */}
          {riwayahById(shownRiwayah).render === 'glyph' ? (
            <View style={styles.arabicGlyphs}>
              <TajweedAyahGlyphs
                surah={surah}
                ayah={ayah}
                fontSize={AYAH_GLYPH_SIZE}
                color={palette.textSolid}
                glyphs={tajweedColoursShown(shownRiwayah, state.prefs.tajweedColours) ? 'tajweed' : 'v2'}
                onWordPress={
                  panel === 'tajweed' || studyReady
                    ? w => {
                        if (w.isEnd) return;
                        // The Tajweed tab reads a tapped word, as it always has.
                        if (panel === 'tajweed') speakWord(surah, ayah, w.position);
                        // With word study on the device a tap selects the word; the
                        // selected one again puts the card away.
                        if (studyReady) setStudyWord(cur => (cur === w.position ? null : w.position));
                      }
                    : undefined
                }
                markedPosition={studyRecord ? studyWord ?? undefined : undefined}
                markColor={`${palette.accentSolid}33`}
              />
              {studyRecord && studyWord != null ? (
                <WordCard
                  surah={surah}
                  ayah={ayah}
                  position={studyWord}
                  word={studyRecord}
                  glyphs={tajweedColoursShown(shownRiwayah, state.prefs.tajweedColours) ? 'tajweed' : 'v2'}
                  open={studyOpen}
                  onToggle={() => setStudyOpen(o => !o)}
                  onRoot={
                    navigation
                      ? root => {
                          onClose();
                          // Pushed, never navigated to: a reader opened from a
                          // root's page would otherwise be popped to reach it.
                          navigation.dispatch(StackActions.push('QuranRoot', { root }));
                        }
                      : undefined
                  }
                />
              ) : null}
            </View>
          ) : arabic &&
            shownRiwayah === 'warsh' &&
            state.prefs.tajweedColours ? (
            <WarshTajweedAyah
              surah={surah}
              ayah={ayah}
              text={arabic}
              style={styles.arabic}
            />
          ) : arabic ? (
            <Text
              style={[
                styles.arabic,
                { color: palette.text },
                // A muṣḥaf's own face, where the text needs it (IndoPak).
                ownFont ? { fontFamily: ownFont } : null,
              ]}>
              {/* Drawn, not the text itself: copy and share keep it as written. */}
              {drawableText(arabic)}
            </Text>
          ) : null}
          <TransliterationLine text={transliteration} style={styles.transliteration} />
          {/* ‹ Previous ayah · Next ayah › — a step either way without
              closing the sheet, right above the texts it changes. The
              chevrons point the way the reading goes in the app's
              language: in Arabic or Urdu the ayah before is on the right
              and its chevron points right. At the Qur'an's first or last
              ayah that button stays, dimmed, so the other does not move. */}
          <View style={styles.stepRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !prevAyah }}
              disabled={!prevAyah}
              hitSlop={6}
              style={({ pressed }) => [
                styles.stepBtn,
                !prevAyah && styles.stepOff,
                pressed && styles.stepPressed,
              ]}
              onPress={() => stepTo(prevAyah)}
            >
              <StepChevron color={palette.muted} back={!rtl} />
              <Text
                style={[styles.stepLabel, { color: palette.muted }]}
                numberOfLines={1}
              >
                {t('quran.previousAyah', 'Previous ayah')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !nextAyah }}
              disabled={!nextAyah}
              hitSlop={6}
              style={({ pressed }) => [
                styles.stepBtn,
                !nextAyah && styles.stepOff,
                pressed && styles.stepPressed,
              ]}
              onPress={() => stepTo(nextAyah)}
            >
              <Text
                style={[styles.stepLabel, { color: palette.muted }]}
                numberOfLines={1}
              >
                {t('quran.nextAyah', 'Next ayah')}
              </Text>
              <StepChevron color={palette.muted} back={rtl} />
            </Pressable>
          </View>
          {/* Translation (v2.14.5) — a section like the tafsir below it,
              closed until asked for, and carrying its own edition picker
              so a reader can read an ayah in a language other than the
              one the app happens to be in. */}
          {/* ONE BLOCK WHILE A SECTION IS OPEN. The tabs, what they opened
              and the way to close it share a ground and an edge, so it
              reads as one thing that was unfolded and can be folded away —
              before, the text simply followed the tabs on the sheet's own
              ground and "Hide" was a small link under it, easily taken for
              part of the text. Closed, the tabs stand alone as they did. */}
          <View
            style={
              panel !== 'none'
                ? [
                    styles.panelCard,
                    { borderColor: palette.border, backgroundColor: palette.bg },
                  ]
                : null
            }
          >
          <View
            accessibilityRole="tablist"
            style={[
              styles.panelTabs,
              {
                borderColor: palette.border,
                // Inside the open block the strip takes the sheet's ground,
                // so it still stands off from what is under it.
                backgroundColor: panel !== 'none' ? palette.card : palette.bg,
              },
              panel !== 'none' && styles.panelTabsInCard,
            ]}
          >
            {(
              [
                [
                  'translation',
                  t('quran.viewToggleTranslation', 'Translation'),
                ],
                ['tafsir', t('quran.tafsir', 'Tafsir')],
                ...(tajweedOffered
                  ? [['tajweed', t('tajweed.sheetSection', 'Tajweed')] as const]
                  : []),
                // There whether or not the set is downloaded: the way to it.
                ...(wordStudyOffered
                  ? [['words', t('wordStudy.tab', 'Words')] as const]
                  : []),
              ] as const
            ).map(([key, label]) => {
              const on = panel === key;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={label}
                  onPress={() => choosePanel(key)}
                  style={[
                    styles.panelTab,
                    on && { backgroundColor: palette.accentBg },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.panelTabLabel,
                      { color: on ? palette.accentSolid : palette.muted },
                    ]}
                  >
                    {label}
                    {/* The open one says it closes: tapping it again does. */}
                    {on ? ' ▴' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {panel === 'tajweed' ? (
            <TextSizeStepper style={styles.sizeStepper} />
          ) : null}
          {translationOpen ? (
            <View style={styles.tafsirBlock}>
              <EditionPicker
                kind="translation"
                editions={QURAN_TRANSLATIONS}
                selectedId={edition}
                appLocale={settings.language}
                onSelect={ed => updateSettings({ quranTranslationEdition: ed.id })}
              />
              <TextSizeStepper style={styles.sizeStepper} />
              {translation ? (
                <>
                  <Text
                    numberOfLines={
                      translationExpanded ? undefined : TRANSLATION_CLAMP_LINES
                    }
                    style={[
                      styles.translation,
                      readingText.style(READING_BASE),
                      { color: palette.muted },
                    ]}
                  >
                    {translation}
                  </Text>
                  {translation.length > LONG_TRANSLATION
                    ? moreToggle(translationExpanded, () =>
                        setTranslationExpanded(v => !v),
                      )
                    : null}
                </>
              ) : (
                <Text style={[styles.tafsirMeta, { color: palette.muted }]}>
                  {translationFetched
                    ? t(
                        'quran.translationFetchedUnavailable',
                        'Translation unavailable — connect to the internet once to download it.',
                      )
                    : t(
                        'quran.translationUnavailable',
                        'No translation for this ayah.',
                      )}
                </Text>
              )}
              {translationDownloading ? (
                <Text style={[styles.tafsirMeta, { color: palette.muted }]}>
                  {t('quran.tafsirDownloadStrip', {
                    defaultValue: 'Downloading {{name}} · {{pct}}%',
                    name: tafsirNameInSentence(translationEditionDef?.label ?? edition),
                    pct: wordMeaningsPct,
                  })}
                </Text>
              ) : translationFetched && translationWhole === false && !IS_WEB_APP ? (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={6}
                  onPress={() => {
                    queueQuranDownload({ kind: 'translation', editionId: edition });
                  }}
                  style={styles.wordMeaningsHeader}
                >
                  <Text
                    style={[styles.moreLink, { color: palette.accentSolid }]}
                  >
                    {t('quran.tafsirGet', {
                      defaultValue: 'Download {{name}} for offline · {{size}}',
                      name: tafsirNameInSentence(translationEditionDef?.label ?? edition),
                      size: translationSizeLabel(translationEditionDef?.approxBytes ?? 0),
                    })}
                  </Text>
                </Pressable>
              ) : null}
              {/* The muṣḥaf has no "Under each verse": this is where its
                  reader turns the Latin line on, and gets it for offline. */}
              <TransliterationSwitch
                style={styles.transliterationSwitch}
                report={{ surah, ayah, text: transliteration }}
              />
            </View>
          ) : null}

          {/* Tafsir (v2.7.28) */}
          {tafsirOpen ? (
            <View style={styles.tafsirBlock}>
              <EditionPicker
                kind="tafsir"
                editions={tafsirEditions}
                selectedId={tafsirEdition.id}
                appLocale={settings.language}
                onSelect={setTafsirEdition}
              />
              <TextSizeStepper style={styles.sizeStepper} />
              {tafsirLoading ? (
                <Text style={[styles.tafsirMeta, { color: palette.muted }]}>
                  {t('quran.loading', 'Loading…')}
                </Text>
              ) : tafsirText ? (
                <>
                  <Text
                    numberOfLines={
                      tafsirExpanded ? undefined : TAFSIR_CLAMP_LINES
                    }
                    style={[
                      styles.tafsirText,
                      readingText.style(READING_BASE),
                      { color: palette.text },
                      tafsirEdition.rtl && styles.tafsirRtl,
                    ]}
                  >
                    {tafsirText}
                  </Text>
                  <View style={styles.tafsirActions}>
                    {tafsirText.length > LONG_TAFSIR
                      ? moreToggle(tafsirExpanded, () =>
                          setTafsirExpanded(v => !v),
                        )
                      : null}
                    {/* Trailing, and after the more/less link rather than
                        before it: reading the rest comes before sending
                        it, and on a passage short enough to need no
                        toggle this is simply the only control here. */}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('quran.shareTafsir', {
                        defaultValue: 'Share this tafsir ({{edition}})',
                        edition: tafsirEdition.label,
                      })}
                      hitSlop={8}
                      onPress={() => void shareTafsir()}
                      style={({ pressed }) => [
                        styles.tafsirShare,
                        { opacity: pressed ? 0.6 : 1 },
                      ]}
                    >
                      <ShareIcon size={15} color={palette.accentSolid} />
                      <Text
                        style={[
                          styles.moreLink,
                          { color: palette.accentSolid },
                        ]}
                      >
                        {t('common.share', 'Share')}
                      </Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <Text style={[styles.tafsirMeta, { color: palette.muted }]}>
                  {t(
                    'quran.tafsirUnavailable',
                    'Tafsir unavailable — connect to the internet once to download it.',
                  )}
                </Text>
              )}
              {tafsirDownloading ? (
                <Text style={[styles.tafsirMeta, { color: palette.muted }]}>
                  {t('quran.tafsirDownloadStrip', {
                    defaultValue: 'Downloading {{name}} · {{pct}}%',
                    name: tafsirNameInSentence(tafsirEdition.label),
                    pct: wordMeaningsPct,
                  })}
                </Text>
              ) : tafsirWhole === false && !IS_WEB_APP ? (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={6}
                  onPress={() => {
                    queueQuranDownload({
                      kind: 'tafsir',
                      editionId: tafsirEdition.id,
                    });
                  }}
                  style={styles.wordMeaningsHeader}
                >
                  <Text
                    style={[styles.moreLink, { color: palette.accentSolid }]}
                  >
                    {t('quran.tafsirGet', {
                      defaultValue: 'Download {{name}} for offline · {{size}}',
                      name: tafsirNameInSentence(tafsirEdition.label),
                      size: tafsirSizeLabel(tafsirEdition.approxBytes),
                    })}
                  </Text>
                </Pressable>
              ) : null}
              {wordMeaningsOffered && wordMeaningsDownloading ? (
                <Text style={[styles.tafsirMeta, { color: palette.muted }]}>
                  {t('quran.wordMeaningsStrip', {
                    defaultValue: 'Downloading word meanings · {{pct}}%',
                    pct: wordMeaningsPct,
                  })}
                </Text>
              ) : wordMeaningsOffered && wordMeaningsHere === false ? (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={6}
                  onPress={() => {
                    queueQuranDownload({ kind: 'wordMeanings' });
                  }}
                  style={styles.wordMeaningsHeader}
                >
                  <Text
                    style={[styles.moreLink, { color: palette.accentSolid }]}
                  >
                    {t(
                      'quran.wordMeaningsGet',
                      'Download Arabic word meanings',
                    )}
                  </Text>
                </Pressable>
              ) : null}
              {wordMeaningsOffered && wordMeanings.length > 0 ? (
                <View style={styles.wordMeanings}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: wordMeaningsOpen }}
                    hitSlop={6}
                    onPress={() => setWordMeaningsOpen(v => !v)}
                    style={styles.wordMeaningsHeader}
                  >
                    <Text
                      style={[styles.moreLink, { color: palette.accentSolid }]}
                    >
                      {t('quran.hardWords', 'Harder words (in Arabic)')}
                      {wordMeaningsOpen ? '  ▴' : '  ▾'}
                    </Text>
                  </Pressable>
                  {wordMeaningsOpen ? (
                    <View>
                      {wordMeanings.map((m, i) => (
                        <Text
                          key={`${i}-${m.word}`}
                          style={[
                            styles.tafsirText,
                            readingText.style(READING_BASE),
                            styles.tafsirRtl,
                            { color: palette.text },
                          ]}
                        >
                          {m.word ? (
                            <Text style={styles.wordMeaningWord}>
                              {m.word}
                              {': '}
                            </Text>
                          ) : null}
                          {m.meaning}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Tajwīd: the āyah's tinted letters and what each colour asks.
              Only where the muṣḥaf can draw them — the Warsh reader has
              no rules data and no coloured faces. */}
          {panel === 'tajweed' ? (
            <TajweedAyahSection surah={surah} ayah={ayah} onClose={onClose} />
          ) : null}
          {panel === 'words' ? (
            <View style={styles.tafsirBlock}>
              <WordsPanel
                view={study}
                surah={surah}
                ayah={ayah}
                arabic={arabic}
                selected={studyRecord ? studyWord : null}
                onSelect={
                  studyReady
                    ? position => {
                        setStudyWord(position);
                        // The card is under the āyah at the top: bring it into view.
                        scrollRef.current?.scrollTo({ y: 0, animated: true });
                      }
                    : undefined
                }
              />
            </View>
          ) : null}
          {panel !== 'none' ? (
            // The block's foot, edge to edge: a bar, not a link in the text.
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('quran.hidePanel', 'Hide')}
              onPress={() => setQuranPrefs({ ayahSheetPanel: 'none' })}
              style={({ pressed }) => [
                styles.hidePanel,
                { borderTopColor: palette.border, backgroundColor: palette.card },
                pressed && styles.stepPressed,
              ]}
            >
              <Text style={[styles.hidePanelLabel, { color: palette.accentSolid }]}>
                ▴  {t('quran.hidePanel', 'Hide')}
              </Text>
            </Pressable>
          ) : null}
          </View>

          {/* Bookmark colours — one bookmark per ayah and ONE PER COLOUR:
              tap the active colour to remove, tap a colour that is on
              another ayah and that bookmark moves here (`addBookmark`).

              One block, read top to bottom: what this ayah has, the
              colours, and under each colour where it is. A colour on this
              ayah is filled with a tick and ringed; a colour on another
              ayah is ringed and names that ayah underneath, so the move a
              tap makes is never a surprise. */}
          <View
            style={[
              styles.bookmarkBlock,
              { borderColor: palette.border ?? palette.muted },
            ]}
          >
            <View style={styles.bookmarkHead}>
              <Text style={[styles.bookmarkTitle, { color: palette.text }]}>
                {t('quran.bookmark', 'Bookmark')}
              </Text>
              <Text
                style={[styles.bookmarkStatus, { color: palette.muted }]}
                numberOfLines={1}
              >
                {bookmark
                  ? t(
                      'quran.bookmarkTapToRemove',
                      'Tap its colour again to remove',
                    )
                  : t('quran.bookmarkPick', 'Pick a colour')}
              </Text>
            </View>
            <View style={styles.swatchRow}>
              {(Object.keys(BOOKMARK_COLORS) as BookmarkColor[]).map(color => {
                const selected = bookmark?.color === color;
                const elsewhere = coloursInUse.get(color);
                const ringed = selected || elsewhere != null;
                const tint = BOOKMARK_COLORS[color];
                return (
                  <Pressable
                    key={color}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={
                      elsewhere
                        ? t('quran.bookmarkColorInUse', {
                            defaultValue:
                              'Bookmark color {{color}} — in use at {{ref}}; tapping moves that bookmark here',
                            color,
                            ref: `${
                              findSurah(elsewhere.surah)?.romanized ?? ''
                            } ${elsewhere.surah}:${elsewhere.ayah}`,
                          })
                        : t('quran.bookmarkColor', {
                            defaultValue: 'Bookmark color {{color}}',
                            color,
                          })
                    }
                    hitSlop={4}
                    onPress={() => {
                      if (selected && bookmark) removeBookmark(bookmark.id);
                      else addBookmark(surah, ayah, page, color);
                    }}
                    style={({ pressed }) => [
                      styles.swatchSlot,
                      pressed && styles.swatchPressed,
                    ]}
                  >
                    <View style={styles.swatchBox}>
                      {ringed ? (
                        <View
                          style={[styles.swatchRing, { borderColor: tint }]}
                        />
                      ) : null}
                      <View style={[styles.swatch, { backgroundColor: tint }]}>
                        {selected ? (
                          <Text style={styles.swatchTick}>✓</Text>
                        ) : null}
                      </View>
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.swatchCaption,
                        {
                          color: selected ? palette.text : palette.muted,
                        },
                      ]}
                    >
                      {selected
                        ? t('quran.bookmarkHere', 'Here')
                        : elsewhere
                        ? `${elsewhere.surah}:${elsewhere.ayah}`
                        : ' '}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {coloursInUse.size > 0 ? (
              <Text style={[styles.bookmarkHint, { color: palette.muted }]}>
                {t(
                  'quran.bookmarkCircledHint',
                  'A ringed colour is on another ayah — picking it moves that bookmark here.',
                )}
              </Text>
            ) : null}
          </View>

          {/**
           * DOES THIS PLACE KEEP ITSELF?
           *
           * A dialog on the way to a bookmark would tax the common case
           * to serve the rare one, so the choice lives here as a line
           * under the colours — set from the reader's default, one tap to
           * change, and it changes THIS bookmark rather than the default.
           *
           * Drawn only once there is a bookmark to talk about. On `ask`
           * it is drawn emphasised, which is the whole of the asking:
           * the question is the control, and answering it is the tap it
           * was already going to take.
           */}
          {bookmark ? (
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: !!bookmark.follows }}
              accessibilityLabel={t(
                'quran.bookmarkFollows',
                'Follows your reading',
              )}
              hitSlop={6}
              onPress={() => setBookmarkFollows(bookmark.id, !bookmark.follows)}
              style={styles.followLine}
            >
              <View
                style={[
                  styles.followBox,
                  {
                    borderColor: BOOKMARK_COLORS[bookmark.color],
                    backgroundColor: bookmark.follows
                      ? BOOKMARK_COLORS[bookmark.color]
                      : 'transparent',
                  },
                ]}
              >
                {bookmark.follows ? (
                  <Text style={styles.followTick}>✓</Text>
                ) : null}
              </View>
              <Text
                style={[
                  styles.followLineLabel,
                  {
                    color:
                      state.prefs.bookmarkFollowDefault === 'ask' &&
                      !bookmark.follows
                        ? palette.text
                        : palette.muted,
                  },
                ]}
              >
                {bookmark.follows
                  ? t('quran.followingOn', 'moves as you read')
                  : t('quran.followingOff', 'stays on this ayah')}
              </Text>
            </Pressable>
          ) : null}

          {/* The reading marker (#41): "Continue reading" starts here. A
              pin rather than a bookmark — there is one of it, it moves on
              as the reader reads on, and it is drawn in the reader until
              it does. Beside the khatmah's own pin, in the other colour,
              because the two are different trails through one book and
              an ayah can carry both. */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: isReadingHere }}
            accessibilityLabel={
              isReadingHere
                ? t('quran.readingPinned', 'Continue reading starts here')
                : t('quran.readingPin', 'Continue reading from here')
            }
            onPress={() => {
              // A marker that is here because reading brought it is not
              // drawn on the page (`LastRead.pinned`); asking for it from
              // the panel pins it, and then it is. Already pinned here:
              // nothing left to do.
              if (isReadingHere && state.lastRead?.pinned) return;
              // The reader this sheet is OPEN IN, which is not always the
              // one the pref remembers — see `activeReaderMode`. What is
              // written here decides whether the home card counts pages
              // and whether the daily-ayah notification opens a page or
              // an ayah, so it has to be the truth.
              setReadingPosition(surah, ayah, page, activeReaderMode(settings));
            }}
            style={({ pressed }) => [
              styles.pinButton,
              {
                backgroundColor: `${READING_COLOR}${
                  isReadingHere ? '33' : '1F'
                }`,
              },
              pressed && styles.pinPressed,
            ]}
          >
            <PinFace
              color={READING_COLOR}
              textColor={palette.text}
              active={isReadingHere}
              label={
                isReadingHere
                  ? t('quran.readingPinned', 'Continue reading starts here')
                  : t('quran.readingPin', 'Continue reading from here')
              }
              // Nothing to undo: the marker is always somewhere.
              action={isReadingHere ? '✓' : t('quran.pinSet', 'Set')}
            />
          </Pressable>

          {/* Khatmah pin (v2.7.28) — only while a plan is active, and
              only where the plan could actually be. Moving the position
              to a page fifty portions ahead is not a move, it is a claim
              that everything between was read; the plan is the thing that
              decides that, from what was read. Already pinned here stays
              offered whatever the window says, so a pin can always be
              taken back off. */}
          {plan &&
          (isKhatmahHere || khatmahPageInWindow(plan, page, riwayah, clock)) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: isKhatmahHere }}
              accessibilityLabel={
                isKhatmahHere
                  ? t('quran.khatmahUnpin', 'Remove khatmah position')
                  : t('quran.khatmahPin', 'Set as my khatmah position')
              }
              onPress={() => {
                if (isKhatmahHere) clearKhatmahPosition();
                else setKhatmahPosition(surah, ayah, page);
              }}
              style={({ pressed }) => [
                styles.pinButton,
                {
                  backgroundColor: `${KHATMAH_COLOR}${
                    isKhatmahHere ? '33' : '1F'
                  }`,
                },
                pressed && styles.pinPressed,
              ]}
            >
              <PinFace
                color={KHATMAH_COLOR}
                textColor={palette.text}
                active={isKhatmahHere}
                label={
                  isKhatmahHere
                    ? t(
                        'quran.khatmahPinnedHere',
                        'Your khatmah is at this ayah',
                      )
                    : t('quran.khatmahPin', 'Set as my khatmah position')
                }
                action={
                  isKhatmahHere
                    ? t('quran.pinRemove', 'Remove')
                    : t('quran.pinSet', 'Set')
                }
              />
            </Pressable>
          ) : null}

          {/* Hifz (#121): the third trail through the book, in its own
              colour. An ayah inside a memorised portion says so and when
              that portion is next due, and can be taken out; any other
              ayah offers the whole surah, or — from the second ayah on,
              short of the last — the surah up to here, which is how a
              stretch still being learned is marked. */}
          {hifzHere ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: true }}
              accessibilityLabel={hifzHereLabel}
              accessibilityHint={t(
                'hifz.sheetNotKnownHint',
                'Takes this ayah and the rest of the portion out of what is by heart; what comes before it stays.',
              )}
              onPress={() => updateHifz(prev => unmarkFrom(prev, surah, ayah, Date.now()))}
              style={({ pressed }) => [
                styles.pinButton,
                { backgroundColor: `${HIFZ_COLOR}33` },
                pressed && styles.pinPressed,
              ]}
            >
              <PinFace
                color={HIFZ_COLOR}
                ink={hifzInk(Boolean(palette.isDark))}
                icon="hifz"
                textColor={palette.text}
                active
                label={hifzHereLabel}
                action={t('hifz.sheetNotKnown', 'Not by heart')}
              />
            </Pressable>
          ) : (
            <>
              {/* The drill that just finished here (#121): the range it
                  played, one tap from the tracker. */}
              {drill && drill.surah === surah ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={drillLabel}
                  onPress={() => {
                    const now = Date.now();
                    updateHifz(prev =>
                      markRange(
                        prev,
                        ayahIndexOf(drill.surah, drill.from),
                        ayahIndexOf(drill.surah, drill.to),
                        dayOf(now),
                        now,
                      ),
                    );
                    clearDrillOffer();
                  }}
                  style={({ pressed }) => [
                    styles.pinButton,
                    { backgroundColor: `${HIFZ_COLOR}1F` },
                    pressed && styles.pinPressed,
                  ]}
                >
                  <PinFace
                    color={HIFZ_COLOR}
                    icon="hifz"
                    textColor={palette.text}
                    active={false}
                    label={drillLabel}
                    action={t('hifz.sheetMark', 'Mark')}
                  />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('hifz.sheetSurah', 'I know this surah by heart')}
                onPress={() => {
                  const now = Date.now();
                  updateHifz(prev => markSurah(prev, surah, dayOf(now), now, 'known'));
                }}
                style={({ pressed }) => [
                  styles.pinButton,
                  { backgroundColor: `${HIFZ_COLOR}1F` },
                  pressed && styles.pinPressed,
                ]}
              >
                <PinFace
                  color={HIFZ_COLOR}
                  icon="hifz"
                  textColor={palette.text}
                  active={false}
                  label={t('hifz.sheetSurah', 'I know this surah by heart')}
                  action={t('hifz.sheetMark', 'Mark')}
                />
              </Pressable>
              {ayah > 1 && ayah < ayahCount(surah) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('hifz.sheetUpTo', 'Memorised up to here')}
                  onPress={() => {
                    const now = Date.now();
                    updateHifz(prev => markUpTo(prev, surah, ayah, dayOf(now), now));
                  }}
                  style={({ pressed }) => [
                    styles.pinButton,
                    { backgroundColor: `${HIFZ_COLOR}1F` },
                    pressed && styles.pinPressed,
                  ]}
                >
                  <PinFace
                    color={HIFZ_COLOR}
                    icon="hifz"
                    textColor={palette.text}
                    active={false}
                    label={t('hifz.sheetUpTo', 'Memorised up to here')}
                    action={t('hifz.sheetMark', 'Mark')}
                  />
                </Pressable>
              ) : null}
              {onMemorise ? (
                <Pressable
                  testID="sheet-memorise"
                  accessibilityRole="button"
                  accessibilityLabel={t('recite.memoriseFromHere', 'Memorise from here')}
                  onPress={() => {
                    onMemorise(surah, ayah);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.pinButton,
                    { backgroundColor: `${HIFZ_COLOR}1F` },
                    pressed && styles.pinPressed,
                  ]}
                >
                  <PinFace
                    color={HIFZ_COLOR}
                    icon="hifz"
                    textColor={palette.text}
                    active={false}
                    label={t('recite.memoriseFromHere', 'Memorise from here')}
                    action={t('recite.memoriseStart', 'Start')}
                  />
                </Pressable>
              ) : null}
            </>
          )}
          {/* Any part of the surah, beside what is already held of it: a
              surah is often memorised in pieces that do not meet (#157). */}
          {/* A stretch in the middle of the surah, by its two ends on the
              page: this ayah is one, and the next one tapped is the other
              (rangePick.ts, as the Play section's "Pick the end on the
              page"). Nobody has to know their passage runs from 23 to 31. */}
          {hifzPick ? (
            <Pressable
              testID="sheet-hifz-picked"
              accessibilityRole="button"
              accessibilityLabel={t('hifz.sheetPicked', {
                defaultValue: 'Memorised: {{range}}',
                range: hifzAyahsName(surah, hifzPick.from, hifzPick.to, t, i18n.language),
              })}
              onPress={() => {
                const now = Date.now();
                const picked = hifzPick;
                updateHifz(prev => markRange(prev, ayahIndexOf(surah, picked.from), ayahIndexOf(surah, picked.to), dayOf(now), now));
                setHifzPick(null);
              }}
              style={({ pressed }) => [
                styles.pinButton,
                { backgroundColor: `${HIFZ_COLOR}33` },
                pressed && styles.pinPressed,
              ]}
            >
              <PinFace
                color={HIFZ_COLOR}
                icon="hifz"
                textColor={palette.text}
                active={false}
                label={t('hifz.sheetPicked', {
                  defaultValue: 'Memorised: {{range}}',
                  range: hifzAyahsName(surah, hifzPick.from, hifzPick.to, t, i18n.language),
                })}
                action={t('hifz.sheetMark', 'Mark')}
              />
            </Pressable>
          ) : (
            <Pressable
              testID="sheet-hifz-from-here"
              accessibilityRole="button"
              accessibilityLabel={t('hifz.sheetFromHere', 'Memorised from here to…')}
              onPress={() => {
                startRangePick(surah, ayah, 'hifz');
                onClose();
              }}
              style={({ pressed }) => [
                styles.pinButton,
                { backgroundColor: `${HIFZ_COLOR}1F` },
                pressed && styles.pinPressed,
              ]}
            >
              <PinFace
                color={HIFZ_COLOR}
                icon="hifz"
                textColor={palette.text}
                active={false}
                label={t('hifz.sheetFromHere', 'Memorised from here to…')}
                action={t('hifz.sheetPick', 'Pick the end')}
              />
            </Pressable>
          )}
          {openHifzRanges ? (
          <Pressable
            testID="sheet-hifz-ranges"
            accessibilityRole="button"
            accessibilityLabel={t('hifz.sheetPart', 'Mark part of this surah')}
            onPress={openHifzRanges}
            style={({ pressed }) => [
              styles.pinButton,
              { backgroundColor: `${HIFZ_COLOR}1F` },
              pressed && styles.pinPressed,
            ]}
          >
            <PinFace
              color={HIFZ_COLOR}
              icon="hifz"
              textColor={palette.text}
              active={false}
              label={t('hifz.sheetPart', 'Mark part of this surah')}
              action={t('hifz.sheetRanges', 'Ranges')}
            />
          </Pressable>
          ) : null}

          {/* PLAY — everything that makes this āyah sound, in one place:
              play from here and repeat at the top, then the reciter,
              speed, memorisation and the range player. The header's
              recitation button lands here. */}
          <View
            onLayout={e => {
              audioSectionY.current = e.nativeEvent.layout.y;
            }}
          >
            <SectionHead label={t('quran.playSection', 'Play')} tight />
            {/* One choice of what to play and one Play button, inside the
                controls: from here, this ayah, a range, the whole surah. */}
            <RecitationControls
              surahNumber={surah}
              ayah={ayah}
              onStartPlayback={onClose}
              presetRange={pickedRange}
              showHideForReview={showHideForReview}
            />
          </View>
        </ScrollView>
      </View>
      <ChoiceSheet
        visible={formatPicker}
        onClose={() => setFormatPicker(false)}
        title={t('common.share', 'Share')}
        subject={reference.trim()}
        choices={[
          {
            id: 'text',
            title: t('quran.shareAsText', 'Share the text'),
            subtitle: t(
              'quran.shareAsTextHelp',
              'The ayah, your translation and the reference',
            ),
            onPress: () => void shareText(),
          },
          {
            id: 'tafsir',
            title: t('quran.shareWithTafsir', 'Share with the tafsir'),
            subtitle: t('quran.shareWithTafsirHelp', {
              defaultValue:
                'The ayah and {{edition}}, instead of the translation',
              edition: tafsirEdition.label,
            }),
            onPress: () => void shareWithTafsir(),
          },
          ...(PICTURE_SHARING
            ? [
                {
                  id: 'image',
                  title: t('quran.shareAsImage', 'Share as image'),
                  subtitle: t('quran.shareAsImageHelp', 'A card with the ayah on it'),
                  // With the card editor on, the picture is made there, so there is
                  // one share path (§4.5).
                  onPress: () => {
                    if (DAILY_CARDS && navigation) {
                      onClose();
                      navigation.dispatch(
                        StackActions.push('CardEditor', { subject: readerAyahCardSubject(surah, ayah) }),
                      );
                    } else {
                      setShareCardVisible(true);
                    }
                  },
                },
              ]
            : []),
          {
            // More than this one ayah: a run in the same surah, to share
            // or to copy (a Play review, 12 Nov 2026).
            id: 'range',
            title: t('quran.shareRange', 'Several ayahs'),
            subtitle: t('quran.shareRangeHelp', {
              defaultValue: 'From this ayah on in {{surah}}, to share or to copy',
              surah: meta?.romanized ?? '',
            }),
            onPress: () => setRangeVisible(true),
          },
        ]}
      />
      <ShareAyahRangeSheet
        visible={rangeVisible}
        onClose={() => setRangeVisible(false)}
        surah={surah}
        ayah={ayah}
        riwayah={riwayah}
        edition={edition}
      />
      <ShareAyahModal
        visible={shareCardVisible}
        onClose={() => setShareCardVisible(false)}
        surah={surah}
        ayah={ayah}
        arabic={arabic}
        arabicFontFamily={ownFont}
        translation={translation}
      />
    </Modal>
  );
}

const HEADER_ICON = 24;

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopStartRadius: 18,
    borderTopEndRadius: 18,
    // The horizontal and bottom padding are applied inline — they carry the
    // safe-area insets with them. See the sheet's own note.
    paddingTop: SPACING.lg,
    gap: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  // Same box for all three, so the glyphs share a size and a centre line.
  headerBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // ‹ Previous ayah at the leading edge, Next ayah › at the trailing one.
  stepRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  // 44 tall with the slop: a thumb's target, though the row reads as text.
  stepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    minHeight: 32,
    flexShrink: 1,
  },
  stepLabel: {
    fontSize: TYPE.footnote.fontSize,
    fontWeight: '500',
    flexShrink: 1,
  },
  stepOff: { opacity: 0.3 },
  stepPressed: { opacity: 0.6 },
  reference: {
    fontSize: TYPE.footnote.fontSize,
    fontWeight: '500',
    letterSpacing: 0.3,
    flexShrink: 1,
  },
  body: { flexGrow: 0 },
  arabic: {
    fontSize: TYPE.title2.fontSize,
    lineHeight: 54,
    textAlign: 'right',
    writingDirection: 'rtl',
    ...arabicTextStyle('quran'),
    ...NO_TEXT_SELECTION,
  },
  // The page-font āyah lays itself out in lines; this is the same air the
  // text version had around it.
  arabicGlyphs: { paddingVertical: SPACING.xs, ...NO_TEXT_SELECTION },
  translation: {
    fontSize: TYPE.callout.fontSize,
    lineHeight: 22,
    marginTop: SPACING.md,
  },
  transliteration: { marginTop: SPACING.sm, ...NO_TEXT_SELECTION },
  transliterationSwitch: { marginTop: SPACING.lg, marginBottom: 0 },
  // Translation · Tafsir · Tajwīd: one row of tabs, none open to begin with.
  panelTabs: {
    flexDirection: 'row',
    marginTop: SPACING.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    padding: 3,
    gap: 3,
  },
  panelTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md - 3,
  },
  panelTabLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  tafsirBlock: { marginTop: SPACING.md, gap: SPACING.sm },
  tafsirMeta: { fontSize: TYPE.footnote.fontSize, fontStyle: 'italic' },
  wordMeanings: { marginTop: SPACING.sm, gap: SPACING.xs },
  wordMeaningsHeader: { alignSelf: 'flex-start' },
  wordMeaningWord: { fontWeight: '500' },
  tafsirText: { fontSize: TYPE.callout.fontSize, lineHeight: 22 },
  // The more/less link keeps the leading edge; the share control is
  // pushed to the trailing one with `marginStart: 'auto'` on the control
  // itself, so it sits correctly whether or not the toggle is drawn —
  // and on the right edge in English, the left in Arabic.
  tafsirActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  tafsirShare: {
    marginStart: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  tafsirRtl: { textAlign: 'right', writingDirection: 'rtl' },
  sizeStepper: { alignSelf: 'flex-end', marginTop: SPACING.sm },
  // The open section's block: its own ground and edge inside the sheet.
  panelCard: {
    marginTop: SPACING.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    overflow: 'hidden',
  },
  // The card carries the top margin while the block is open.
  panelTabsInCard: { marginTop: 0 },
  hidePanel: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    marginTop: SPACING.md,
    // Out to the block's edges, past its padding.
    marginHorizontal: -SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  hidePanelLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  moreLink: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '500',
    marginTop: SPACING.xs,
  },
  bookmarkBlock: {
    marginTop: SPACING.md,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    gap: SPACING.xs,
  },
  bookmarkHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  bookmarkTitle: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  bookmarkStatus: { fontSize: TYPE.caption.fontSize, flexShrink: 1 },
  swatchRow: { flexDirection: 'row', justifyContent: 'space-between' },
  swatchSlot: { alignItems: 'center', gap: 2, minWidth: 48 },
  swatchPressed: { opacity: 0.6 },
  swatchBox: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The ring around a colour that is taken: a gap, then the colour's own line.
  swatchRing: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
    borderRadius: RADIUS.full,
    borderWidth: 2, // tokens-ok-line: the ring around a taken colour
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchTick: {
    color: '#fff', // tokens-ok-line: ink on the bookmark's own colour
    fontSize: TYPE.label.fontSize,
    fontWeight: '500',
    includeFontPadding: false,
  },
  swatchCaption: { fontSize: TYPE.caption.fontSize, fontWeight: '400' },
  bookmarkHint: { fontSize: TYPE.caption.fontSize },
  followLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  followBox: {
    width: 18,
    height: 18,
    borderRadius: RADIUS.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followTick: {
    color: '#fff', // tokens-ok-line: ink on the bookmark's own colour
    fontSize: TYPE.label.fontSize,
    fontWeight: '500',
    includeFontPadding: false,
  },
  followLineLabel: { fontSize: TYPE.footnote.fontSize, flexShrink: 1 },
  // The two pins (reading marker, khatmah position) are BUTTONS: a tinted
  // face, an icon, and an action on the end that says what a tap does.
  pinButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.sm,
    minHeight: 44,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.xs,
    paddingStart: SPACING.xs + 2,
    paddingEnd: SPACING.xs + 2,
  },
  pinPressed: { opacity: 0.7 },
  pinIcon: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '400', flex: 1 },
  pinAction: {
    minWidth: 56,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
    alignItems: 'center',
  },
  pinActionText: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  // The emerald button takes the row's full width; repeat and share share
  // the line below it, so the ranking is visible before it is read.
});

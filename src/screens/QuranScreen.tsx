// hover-ok: list-row / settings-row / sheet pressables. Hover-state
// treatment would visually noise these dense surfaces; the touch
// feedback (pressed opacity / ripple) is the right affordance here.
/**
 * Quran index screen — Quran Reader v2
 * (docs/quran-reader-plan.md, QR-10/11/12/21/22/23).
 *
 * Three tabs: Surah / Juz / Bookmarks, plus search across surah names,
 * Arabic text (diacritic-insensitive) and the active translation.
 * Above the tabs: the doors back into the book (the khatmah's next page,
 * the reading marker, the bookmarks the reader put there), one row that
 * leads to the khatmah's own page — beside Tilāwah's, until there is a
 * plan — and, for a reader who switched it on in Settings, the verse of
 * the day. The khatmah card itself is `KhatmahScreen`; what sits under
 * each verse is chosen in Settings → Quran and on any āyah.
 */
import { ReadRecommendations } from './quran/ReadRecommendations';
import { NO_TEXT_SELECTION } from '../quran/noTextSelection';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation, useScrollToTop } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Animated,
  FlatList,
  Modal,
  type ColorValue,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  Pressable,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { afterInteractions } from '../utils/afterInteractions';
import { useTranslation } from 'react-i18next';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';
import { useLayoutRtl } from '../i18n/useLayoutRtl';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useKeyboardInset } from '../hooks/useKeyboardInset';
import { useKeyboardAwareScroll } from '../hooks/useKeyboardAwareScroll';
import { useAppPalette } from '../hooks/useAppPalette';
import type { AppPalette } from '../theme/appPalette';
import { SegmentedControl } from '../components/ui';
import { useBreakpoint } from '../responsive/breakpoints';
import { useAndroidSubScreenBack } from '../navigation/useAndroidSubScreenBack';
import type { RootStackParamList } from '../navigation/types';
import { findPageForAyah, pagesForRiwayah, totalPagesForRiwayah } from '../quran/pages';
import { hydrateRiwayahData, useRiwayahAvailability } from '../quran/riwayahData';
import { warmMushafLayout } from '../quran/mushafLayout';
import { RIWAYAT, resolveRiwayah } from '../quran/riwayat';
import { DAILY_CARDS, PICTURE_SHARING } from '../config/features';
import { dailyAyahCardSubject } from '../daily/entry';
import { ChoiceSheet } from '../components/ui/ChoiceSheet';
import { ShareAyahRangeSheet } from '../quran/mushaf/ShareAyahRangeSheet';
import { ayahShareText, ayahWithTafsirShareText } from '../share/shareText';
import { findSurah, loadSurah, SURAHS, type SurahIndex } from '../quran/quran';
import { getAyahTranslation } from '../quran/translations';
import { useActiveEdition } from '../quran/useActiveEdition';
import {
  hydrateQuranState,
  setQuranPrefs,
  useQuranState,
  BOOKMARK_COLORS,
} from '../quran/quranState';
import { activeKhatmah } from '../quran/khatmahProgress';
import {
  removeBookmark,
  setBookmarkFollows,
  setBookmarkShortcut,
  setHomeBookmark,
  toggleStar,
} from '../quran/readerMarks';
import { loadTafsir, resolveTafsirEdition } from '../quran/tafsir';
import { useIslamicDay } from '../hijri/useIslamicDay';
import { selectQuranCardState } from '../quran/quranCardState';
import { ResumeDoors } from '../quran/ResumeDoors';
import { searchQuran, type QuranSearchResult } from '../quran/search';
import { isolate, spacedRoot } from '../quran/wordStudy/labels';
import { rootForQuery } from '../quran/wordStudy/rootPage';
import { wordStudyRoots } from '../quran/wordStudy/wordStudyStore';
import { useVerseOfTheDay } from '../quran/useVerseOfTheDay';
import { SyncHint } from './sync/SyncHint';
import { cardEdgeStyle } from '../theme/chrome';
import { TYPE, arabicTextStyle } from '../theme/typography';
import {
  surahHeaderGlyph,
  surahHeaderStyle,
  SURAH_ROW_DIRECTION,
  surahNameSize,
} from '../quran/surahHeaderGlyph';
import { useMinimalUi, useTabBarInset } from '../navigation/tabBarInset';
import { useTabPageTop } from '../navigation/useTabPageTop';
import {
  QuranDownloadStripView,
  useQuranDownloadRun,
} from '../quran/QuranDownloadStrip';
import { stripShowsRun } from '../quran/quranDownloadManager';
import { SyncHeaderButton } from './sync/SyncHeaderButton';
import { TilawahRow } from './quran/TilawahRow';
import { KhatmahEntry } from './quran/KhatmahEntry';
import { HifzEntry, reviewPortions } from './quran/HifzEntry';
import { dayOf as hifzDayOf, overdueBy } from '../quran/hifz';
import { useTabBarScroll } from '../navigation/tabBarVisibility';
import { RADIUS, SPACING } from '../theme/tokens';
import { tajweedColoursShown } from '../quran/tajweed/tajweedSupport';
import { useSheetSides } from '../responsive/sheetSides';
import { IS_WEB_APP } from '../config/webApp';
import { solidColor } from '../theme/appPalette';
import { useConst } from '../hooks/useConst';
import { useKeepLatest } from '../hooks/useLatest';
import { useRenderClock } from '../hooks/useRenderClock';
import { withArabicUi } from '../i18n/ArabicUiScope';

type Tab = 'surah' | 'juz' | 'bookmarks';
const TABS: Tab[] = ['surah', 'juz', 'bookmarks'];
/** A page that is not the one in front is a card, set back this far. */
const CARD_SCALE = 0.92;
const CARD_DIM = 0.55;
/** How far, in dp, a touch on the shared top travels before it is a drag (#158). */
const TOP_DRAG_SLOP = 16;
/** The lists report their offset on the native driver — the shared top follows it there. */
const AnimatedFlatList = Animated.FlatList;

/**
 * The surahs with a standing appointment — issue #23.
 *
 * Al-Kahf on Friday and Al-Mulk before sleep, both named in well-known
 * ḥadīth, are the two people open on a schedule rather than look up.
 * Deliberately just the two: a shortcut row grows into a second list the
 * moment it tries to be a favourites feature, and this one is meant to
 * cost nothing to skip.
 */

type JuzRow = { juz: number; page: number; startSurah: SurahIndex | undefined };

/** The gap between cards on a light page: the page's colour, a shade deeper. */
const GAP_SHADE = 'rgba(0,0,0,0.07)';

/**
 * The four rounded corners of a moving card, as masks: each is the square
 * outside a quarter circle, painted the colour of the gap behind the card
 * (the page colour with the light shade over it, or the dark gap), so the
 * square page reads as a rounded card.
 */
function CardCorners({ bg, gap }: { bg: ColorValue; gap: ColorValue }) {
  const r = RADIUS.xl;
  const d = `M0 0 H${r} A${r} ${r} 0 0 0 0 ${r} Z`;
  const shade = gap === GAP_SHADE;
  const corner = (
    <Svg width={r} height={r}>
      <Path d={d} fill={shade ? bg : gap} />
      {shade ? <Path d={d} fill={GAP_SHADE} /> : null}
    </Svg>
  );
  return (
    <>
      <View style={[styles.corner, { top: 0, left: 0 }]}>{corner}</View>
      <View style={[styles.corner, { top: 0, right: 0, transform: [{ rotate: '90deg' }] }]}>{corner}</View>
      <View style={[styles.corner, { bottom: 0, right: 0, transform: [{ rotate: '180deg' }] }]}>{corner}</View>
      <View style={[styles.corner, { bottom: 0, left: 0, transform: [{ rotate: '270deg' }] }]}>{corner}</View>
    </>
  );
}

/** The inset hairline under a surah or juz row. Nothing under flat chrome. */
function RowLine({ palette }: { palette: AppPalette }) {
  if (palette.flatChrome) return null;
  return (
    <View
      pointerEvents="none"
      style={[styles.rowLine, { backgroundColor: palette.border }]}
    />
  );
}

function QuranScreenPage() {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — resolveRiwayah() (pageCache); totalPagesForRiwayah() (pageCache)
  // (tools/compiler-impure.js; babel.reactCompiler.js has why that matters).
  'use no memo';
  // The time as of this render, as a value the React Compiler sees change
  // (hooks/useRenderClock.ts): the clock read here directly is kept stale.
  const clock = useRenderClock();
  const quranWide = useBreakpoint() !== 'compact';
  const listCap = quranWide ? styles.listWide : null;
  const { t, i18n } = useTranslation();
  const { palette, isDark } = useAppPalette();
  const sheetEdges = useSheetSides();
  // Under Minimal (settings.minimalUi) a sideways drag turns the TAB
  // (MinimalSwipe), so the three lists do not page by it; their selector
  // still does. As the navigator reads it (tabBarInset.ts): where the
  // swipe is off — the Mac, beside a vertical bar — the lists keep theirs.
  const minimal = useMinimalUi();
  // Two dialogs on this screen open with an autoFocus field in them.
  const keyboardInset = useKeyboardInset();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  useAndroidSubScreenBack();
  /**
   * Pressing the Quran tab while already on it returns to the top — the
   * same rule as Today, the Log, Duas and Settings, and the one this
   * screen most needs: the surah list is 114 rows and the juz list 30, so
   * "back to the top" was otherwise a long swipe with no shortcut.
   *
   * ONE ref for the list in front. All three lists are mounted — they
   * are the pager's cards — so this is pointed at whichever page is
   * current (`pageRefs`, and the effect on `tab` below).
   */
  const listRef = useRef<FlatList>(null);
  useScrollToTop(listRef);
  // The search box lives in the list header, so it travels with the
  // list: tap it after scrolling and it is the list that has to move.
  const kb = useKeyboardAwareScroll<FlatList>(listRef);
  const isArabic = i18n.language === 'ar';
  const quran = useQuranState();
  /**
   * The muṣḥaf the lists count pages in — the one the reader will open.
   * Every page number on this screen (a surah's, a juz's, the go-to-page
   * box) is a page of THAT print, so a juz row says where the juz starts
   * in the book the reader actually reads, and tapping it opens there.
   */
  useRiwayahAvailability();
  const listRiwayah = resolveRiwayah(quran.prefs.riwayah);
  // What is playing is no longer this screen's business: the bar under
  // the title names it and opens both the player and the reader, on
  // every screen. The card that used to do that here sat forty points
  // under the bar saying the same surah and ayah.
  /**
   * Is there a second muṣḥaf to offer at all?
   *
   * The TABLE, not what this device has installed — the link's job is to
   * lead someone to the screen where they can get one, so it has to be
   * there before they have it. It disappears only in a build that knows
   * one recitation, which is a build with nothing to link to.
   */
  const riwayahOffered = RIWAYAT.some(r => r.render !== 'glyph' && r.source);
  const edition = useActiveEdition();

  useEffect(() => {
    void hydrateQuranState();
    void hydrateRiwayahData();
  }, []);

  // Whoever is on this tab is one tap from the reader. Its page-layout
  // data — the largest file in the app — comes in now, once the list has
  // settled, instead of during the push transition of the surah they tap.
  const riwayahForWarm = quran.prefs.riwayah;
  const tajweedForWarm = tajweedColoursShown(quran.prefs.riwayah, quran.prefs.tajweedColours);
  useEffect(() => {
    const task = afterInteractions(() =>
      warmMushafLayout(riwayahForWarm, tajweedForWarm),
    );
    return () => task.cancel();
  }, [riwayahForWarm, tajweedForWarm]);

  const [tab, setTab] = useState<Tab>('surah');
  const tabRef = useRef<Tab>(tab);
  useKeepLatest(tabRef, tab);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<QuranSearchResult[] | null>(null);
  // Go-to-page (v2.8.5) — a page number typed here opens the mushaf there.
  const tabBarInset = useTabBarInset();
  const pageTop = useTabPageTop();
  /**
   * The download strip, when anything is downloading.
   *
   * This tab draws no header (see `useTabPageTop`), so the strip is the
   * top of the page while it is up and has to clear the status bar
   * itself — `pageTop` minus its own breathing room is exactly that
   * inset. The lists then start below the strip rather than below the
   * status bar, or the page would open with a band of nothing in it.
   */
  const download = useQuranDownloadRun();
  const stripOn = stripShowsRun(download);
  const listTop = stripOn ? SPACING.md : pageTop;
  // The bar gets out of the way while reading — see tabBarVisibility.ts.
  const tabBarScroll = useTabBarScroll();
  const [pageJumpVisible, setPageJumpVisible] = useState(false);
  const [pageJumpText, setPageJumpText] = useState('');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounced full-text search (QR-22).
  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    searchTimer.current = setTimeout(() => {
      void searchQuran(q, edition, 50).then(setResults);
    }, 300);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query, edition]);

  // A root typed as three or four Arabic letters (word study, #147): a row
  // above the text results that opens its page. Only with the set on the
  // device and the muṣḥaf in Ḥafṣ, whose words the set describes; Latin,
  // or anything else, changes nothing.
  const [rootHit, setRootHit] = useState<{ root: string; n: number } | null>(null);
  useEffect(() => {
    let live = true;
    const q = query.trim();
    if (IS_WEB_APP || listRiwayah !== 'hafs' || !/[\u0621-\u064A]/.test(q)) {
      setRootHit(null);
      return;
    }
    void wordStudyRoots().then(
      index => {
        if (!live) return;
        const root = index ? rootForQuery(q, index) : null;
        setRootHit(root && index ? { root, n: index[root].n } : null);
      },
      () => {
        if (live) setRootHit(null);
      },
    );
    return () => {
      live = false;
    };
  }, [query, listRiwayah]);

  // Verse of the day (QR-23). The hook re-reads the date at midnight and on
  // resume, so the card and the daily notification — which now schedules the
  // same date-seeded verse — never show different ayahs.
  const votdRef = useVerseOfTheDay();
  // A setting now (Settings → Quran), off unless asked for: the card is
  // one more thing above the surah list, and most readers never opened
  // it. Off, nothing below is fetched either.
  const votdOn = quran.prefs.verseOfDay;
  const [votdArabic, setVotdArabic] = useState('');
  useEffect(() => {
    if (!votdOn) return;
    let cancelled = false;
    void loadSurah(votdRef.surah).then(loaded => {
      if (cancelled || !loaded) return;
      setVotdArabic(loaded.arabic[votdRef.ayah - 1] ?? '');
    });
    return () => {
      cancelled = true;
    };
  }, [votdRef, votdOn]);
  // Fetched, not read: the editions live on disk now rather than in the
  // JS bundle. Empty for the first frame, which the card already handles
  // — it falls back to the reference alone.
  const [votdTranslation, setVotdTranslation] = useState('');
  useEffect(() => {
    if (!votdOn) return;
    let cancelled = false;
    getAyahTranslation(edition, votdRef.surah, votdRef.ayah)
      .then(text => {
        if (!cancelled) setVotdTranslation(text);
      })
      .catch(() => {
        if (!cancelled) setVotdTranslation('');
      });
    return () => {
      cancelled = true;
    };
  }, [edition, votdRef, votdOn]);
  const votdSurah = findSurah(votdRef.surah);
  // Second row of the card follows the app-wide companion mode (v2.7.40) —
  // the toggle here IS the global switch, and the edition caption below
  // opens the shared companion-text sheet.
  const votdMode = quran.prefs.companionMode;
  const [votdTafsir, setVotdTafsir] = useState<string | null>(null);
  // Tafsir can be long — show a few lines by default with a "Show more" expand.
  const [votdExpanded, setVotdExpanded] = useState(false);
  /**
   * Is the verse-of-the-day card open, and is the search field showing?
   *
   * The first is a preference, because the answer should survive leaving
   * the tab — someone who opened the card wants it open tomorrow too. The
   * second is not: a search is a thing you are doing right now, and coming
   * back to the tab a day later to find a stale query in a field you
   * forgot about is worse than one tap.
   */
  const votdOpen = quran.prefs.verseOfDayOpen;
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    if (!votdOn || votdMode !== 'tafsir') return;
    let cancelled = false;
    // The user's chosen tafsir edition — not the locale default (v2.7.40).
    const ed = resolveTafsirEdition(
      quran.prefs.tafsirEditionId,
      (i18n.language || 'en').slice(0, 2),
    );
    if (!ed) return;
    setVotdTafsir(null);
    void loadTafsir(ed.id, votdRef.surah, votdRef.ayah).then(text => {
      if (!cancelled) setVotdTafsir(text);
    });
    return () => {
      cancelled = true;
    };
  }, [votdOn, votdMode, votdRef, i18n.language, quran.prefs.tafsirEditionId]);

  // ── Sharing the ayah of the day, as the reader shares an ayah ───────
  const [votdShareOpen, setVotdShareOpen] = useState(false);
  const [votdRangeOpen, setVotdRangeOpen] = useState(false);
  const votdReference = `${votdSurah?.romanized ?? ''} ${votdRef.surah}:${votdRef.ayah}`;
  const votdTafsirEdition = resolveTafsirEdition(quran.prefs.tafsirEditionId, (i18n.language || 'en').slice(0, 2));
  const shareVotdText = async () => {
    // Fetched if the card has not shown it yet: a message sent with the
    // translation missing cannot be corrected (the reader's rule).
    const translation = votdTranslation || (await getAyahTranslation(edition, votdRef.surah, votdRef.ayah).catch(() => ''));
    try {
      await Share.share({ message: ayahShareText({ arabic: votdArabic, translation, reference: votdReference }) });
    } catch {
      /* cancelled */
    }
  };
  const shareVotdWithTafsir = async () => {
    const ed = votdTafsirEdition;
    const text = ed ? votdTafsir ?? (await loadTafsir(ed.id, votdRef.surah, votdRef.ayah).catch(() => null)) : null;
    if (!ed || !text) {
      // Nothing to send: open the ayah's tafsir in the reader, where its own
      // loader and empty state are, rather than sending an empty explanation.
      navigation.navigate('QuranSurah', { surahNumber: votdRef.surah, scrollToAyah: votdRef.ayah, tafsirAyah: votdRef.ayah });
      return;
    }
    try {
      await Share.share({ message: ayahWithTafsirShareText({ arabic: votdArabic, tafsir: text, edition: ed.label, reference: votdReference }) });
    } catch {
      /* cancelled */
    }
  };

  const openSurah = (
    surahNumber: number,
    scrollToAyah?: number,
    page?: number,
    sessionBookmarkId?: string,
    sessionKhatmah?: boolean,
  ) => {
    navigation.navigate('QuranSurah', {
      surahNumber,
      scrollToAyah,
      initialPage: page,
      sessionBookmarkId,
      sessionKhatmah,
    });
  };

  /**
   * Open the mushaf at a typed page. The reader is addressed by surah, so
   * the page has to name the surah it starts inside — otherwise the header
   * and the khatmah bookkeeping would be talking about a different place
   * than the page on screen.
   */
  const goToPage = (text: string) => {
    const n = Number(text.trim());
    if (!Number.isFinite(n)) return;
    const page = Math.max(1, Math.min(totalPagesForRiwayah(listRiwayah), Math.round(n)));
    const surah = pagesForRiwayah(listRiwayah).find(p => p.page === page)?.start.surah ?? 1;
    setPageJumpVisible(false);
    openSurah(surah, undefined, page);
  };

  // ── Surah tab data (name filter applies instantly) ──────────────────
  const filteredSurahs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SURAHS;
    return SURAHS.filter(
      s =>
        s.romanized.toLowerCase().includes(q) ||
        s.english.toLowerCase().includes(q) ||
        s.arabic.includes(query.trim()) ||
        String(s.number) === q,
    );
  }, [query]);

  // ── Juz tab data ────────────────────────────────────────────────────
  const juzRows: JuzRow[] = useMemo(() => {
    const rows: JuzRow[] = [];
    for (let j = 1; j <= 30; j++) {
      const firstPage = pagesForRiwayah(listRiwayah).find(p => p.juz === j);
      if (!firstPage) continue;
      rows.push({
        juz: j,
        page: firstPage.page,
        startSurah: findSurah(firstPage.start.surah),
      });
    }
    return rows;
  }, [listRiwayah]);

  /**
   * The Juz tab answers the search field too.
   *
   * It ignored it: "Kahf" typed on the Juz tab left all thirty parts
   * standing under "0 ayah matches", which reads as "no part holds
   * al-Kahf". A part is kept when its number is the query, or when any
   * of its pages carries a surah the name filter kept.
   */
  const shownJuz: JuzRow[] = useMemo(() => {
    const q = query.trim();
    if (!q) return juzRows;
    const wanted = new Set(filteredSurahs.map(s => s.number));
    return juzRows.filter(row => {
      if (String(row.juz) === q) return true;
      return pagesForRiwayah(listRiwayah).some(p => {
        if (p.juz !== row.juz) return false;
        const last = p.end == null ? 114 : p.end.ayah === 1 ? p.end.surah - 1 : p.end.surah;
        for (let s = p.start.surah; s <= last; s++) if (wanted.has(s)) return true;
        return false;
      });
    });
  }, [query, filteredSurahs, juzRows, listRiwayah]);

  // ── Header (cards + tabs + search) ──────────────────────────────────
  // The two doors, from the selector Home's card uses (#41). Subscribed
  // to the boundary because the day's portion turns at maghrib and no
  // state this screen holds turns with it.
  useIslamicDay();
  const doors = selectQuranCardState(quran, clock);
  const plan = activeKhatmah(quran);
  // Bar widths. Clamped because a plan synced from another device can
  // claim more read than the book holds, and a negative width crashes.

  /**
   * An honest scroll indicator — v2.14.5.
   *
   * Without `getItemLayout` a virtualised list can only report the height
   * of what it has actually measured, and it says so: the tail spacer is
   * capped at the highest measured frame. So the content starts out
   * looking about a dozen rows long, the indicator is drawn huge, and it
   * shrinks all the way down the surah list as the real height arrives —
   * which means its POSITION was lying too, from the top, where it
   * matters most.
   *
   * Both numbers are measured rather than assumed, because both move
   * with the user's font-size setting: the header once (it holds the
   * search box, the tabs and the continue-reading card), and the first
   * row once. Until both have arrived `getItemLayout` is undefined and
   * the list behaves exactly as it did before.
   *
   * The rows are separated by the content container's `gap`, and it sits
   * inside its `padding`, so both belong in the offset — hence the two
   * named constants shared with the stylesheet rather than two numbers
   * typed twice.
   */
  /**
   * THE PAGER — Surah, Juz and Bookmarks side by side.
   *
   * A swipe drags the next page in under the finger, and the pages read
   * as CARDS while they move: the one leaving sinks back and dims, the one
   * arriving rises to full size, with a darker gap between them. Release
   * past half way (or flick) and it settles on the next; otherwise it
   * springs back. The segmented control drives the same pager, so a tap
   * slides the cards too, rather than swapping the list out from under.
   *
   * The pager itself is pinned left-to-right and, in a mirrored layout,
   * takes its pages in reverse — Surah stays at the start of the row and
   * a swipe towards the end of the row is still "next". Each page then
   * lays itself out in the app's own direction.
   */
  const layoutRtl = useLayoutRtl();
  const reduceMotion = useReduceMotion();
  const order = useMemo<Tab[]>(() => (layoutRtl ? [...TABS].reverse() : TABS), [layoutRtl]);
  const [pageW, setPageW] = useState(0);
  const pagerRef = useRef<ScrollViewInstance>(null);
  const scrollX = useConst(() => new Animated.Value(0));
  const pageRefs = useRef<Record<Tab, FlatList | null>>({ surah: null, juz: null, bookmarks: null });
  /** Each list's ref: kept per page, and `listRef` follows the one in front. */
  const pageRef = useMemo(() => {
    const make = (pageTab: Tab) => (r: FlatList | null) => {
      pageRefs.current[pageTab] = r;
      if (pageTab === tabRef.current) listRef.current = r;
    };
    return { surah: make('surah'), juz: make('juz'), bookmarks: make('bookmarks') };
  }, []);
  useEffect(() => {
    listRef.current = pageRefs.current[tab];
  }, [tab]);
  /**
   * THE SHARED TOP — doors, khatmah, search and the selector — sits over
   * the pager, and each list starts with a gap its height (`topH`). It
   * follows the list in front up and out of the way, one point for one,
   * exactly as when it was part of the list.
   *
   * Three lists, one top: so before the front changes, the others are
   * lined up (`alignPages`). While the top is still partly in view, every
   * list is put at the same offset; once it is gone, any list still
   * showing it is moved to where it just isn't. The top therefore stands
   * still through a swipe, whichever list it then follows.
   */
  const [topH, setTopH] = useState(0);
  const [pagerH, setPagerH] = useState(0);
  const scrollYs = useRef<Record<Tab, Animated.Value>>({
    surah: new Animated.Value(0),
    juz: new Animated.Value(0),
    bookmarks: new Animated.Value(0),
  }).current;
  const lastY = useRef<Record<Tab, number>>({ surah: 0, juz: 0, bookmarks: 0 });
  const topHRef = useRef(topH);
  useKeepLatest(topHRef, topH);
  const alignPages = useCallback(() => {
    const from = tabRef.current;
    const y = lastY.current[from];
    const h = topHRef.current;
    for (const p of TABS) {
      if (p === from) continue;
      const target = y < h ? y : Math.max(lastY.current[p], h);
      if (Math.abs(target - lastY.current[p]) < 0.5) continue;
      pageRefs.current[p]?.scrollToOffset({ offset: target, animated: false });
      lastY.current[p] = target;
      scrollYs[p].setValue(target);
    }
  }, [scrollYs]);
  const onListScroll = useMemo(() => {
    const make = (p: Tab) =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollYs[p] } } }], {
        useNativeDriver: true,
        listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
          lastY.current[p] = e.nativeEvent.contentOffset.y;
          tabBarScroll.onScroll?.(e);
        },
      });
    return { surah: make('surah'), juz: make('juz'), bookmarks: make('bookmarks') };
  }, [scrollYs, tabBarScroll]);
  const topShift = useMemo(() => {
    const h = Math.max(1, topH);
    return scrollYs[tab].interpolate({ inputRange: [0, h], outputRange: [0, -h], extrapolate: 'clamp' });
  }, [scrollYs, tab, topH]);
  /**
   * A drag that starts on the top scrolls the list under it, as it did
   * when the top was the list's own header — it is only laid over it now.
   *
   * It waits for TOP_DRAG_SLOP of travel before it takes the touch (#158).
   * Everything on the top is a button — the Hifz door, "Revise today" and
   * its rows — and a pan that wins takes the press with it. The list below
   * gives a press the system's touch slop, which is 8 dp on most phones but
   * more on some (EMUI among them), so a tap that wandered 9–12 dp opened a
   * surah in the list and did nothing on the card above it. Past every
   * slop a phone ships with, the top is never stricter than the list.
   */
  const dragFrom = useRef(0);
  const topDrag = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-TOP_DRAG_SLOP, TOP_DRAG_SLOP])
        .failOffsetX([-TOP_DRAG_SLOP - 8, TOP_DRAG_SLOP + 8])
        .runOnJS(true)
        .onStart(() => {
          dragFrom.current = lastY.current[tabRef.current];
        })
        .onUpdate(e => {
          listRef.current?.scrollToOffset({
            offset: Math.max(0, dragFrom.current - e.translationY),
            animated: false,
          });
        })
        .onEnd(e => {
          if (Math.abs(e.velocityY) < 300) return;
          listRef.current?.scrollToOffset({
            offset: Math.max(0, dragFrom.current - e.translationY - e.velocityY * 0.25),
            animated: true,
          });
        }),
    [],
  );
  const searching = searchOpen || query.trim() !== '' || results != null;
  // Where the pager opens, and only that: worked out again for a new width
  // or order, never for a new tab. Fabric writes a changed `contentOffset`
  // onto the scroll view at once, and `goToTab` changes the tab in the same
  // breath as it starts the animated scrollTo; on the Mac (Catalyst) the
  // animation then went its whole distance on from where the jump put it,
  // so Juz tapped from Surah settled on Bookmarks — the Today table's
  // "every press moves two days" (TodayCard, "WHERE THE PAGER OPENS").
  const openingX = useMemo(
    () => order.indexOf(tabRef.current) * pageW,
    [order, pageW],
  );
  const goToTab = useCallback(
    (next: Tab) => {
      alignPages();
      setTab(next);
      if (pageW > 0) {
        pagerRef.current?.scrollTo({ x: order.indexOf(next) * pageW, y: 0, animated: !reduceMotion });
      }
    },
    [alignPages, order, pageW, reduceMotion],
  );
  // A new width (rotation) or a mirrored row: stay on the same page.
  useEffect(() => {
    if (pageW > 0) {
      const x = order.indexOf(tabRef.current) * pageW;
      // A frame later, not in the commit that changed the width. A
      // foldable's fold re-creates the pager's native view, and a scroll
      // command issued in the same commit reached the view being torn down
      // ("Caught exception executing ViewCommand … scrollTo"); by the next
      // frame the ref is the one on screen.
      const frame = requestAnimationFrame(() =>
        pagerRef.current?.scrollTo({ x, y: 0, animated: false }),
      );
      // And the value the cards are drawn from. A ScrollView placed by its
      // `contentOffset` (or a scrollTo that moves nothing) sends no scroll
      // event on iOS, so `scrollX` stayed at 0 — which is the FIRST slot.
      // In Arabic and Urdu the Surah page is the last slot, so on first open
      // it was drawn as a card mid-swipe, shrunk and dimmed with its corners
      // on, until a touch scrolled it and the event arrived.
      scrollX.setValue(x);
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, [order, pageW, scrollX]);
  const onPagerSettled = useCallback(
    (x: number) => {
      if (pageW <= 0) return;
      const slot = Math.max(0, Math.min(order.length - 1, Math.round(x / pageW)));
      const next = order[slot];
      if (next !== tabRef.current) setTab(next);
    },
    [order, pageW],
  );
  const onPagerScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true }),
    [scrollX],
  );


  const [headerH, setHeaderH] = useState<Record<Tab, number>>({ surah: 0, juz: 0, bookmarks: 0 });
  const [surahRowH, setSurahRowH] = useState(0);
  const [juzRowH, setJuzRowH] = useState(0);
  const itemLayoutFor = useCallback(
    (rowH: number, pageTab: Tab) =>
      headerH[pageTab] > 0 && rowH > 0
        ? (_: unknown, index: number) => ({
            length: rowH,
            offset:
              topH + headerH[pageTab] + HEADER_GAP + index * (rowH + LIST_GAP),
            index,
          })
        : undefined,
    [headerH, topH],
  );

  /**
   * EVERYTHING DOWN TO THE TAB SELECTOR — shared by the three pages, and
   * not part of any of them. It is laid over the pager (see `topShift`)
   * and scrolls away with whichever list is in front, so the page reads
   * as it always did; but a swipe moves only what is under the selector.
   */
  const topHeader = (
    <View style={[styles.topWrap, listCap]}>
      {/* The doors back into the book — the khatmah's next page and the
          reading marker, both when the reader keeps both (#41). The same
          rows Home draws, from the same selector, so the two screens
          cannot disagree about where "Continue" leads. Absent when there
          is nothing to continue: this screen IS the way in. */}
      {doors.khatmah || doors.reading || doors.shortcuts.length > 0 ? (
        <View
          style={[
            styles.doorsCard,
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
          ]}>
          <ResumeDoors
            state={doors}
            // One line a door: there can be three and more here.
            dense
            // Both the page and the ayah, whichever reader recorded the
            // place: the muṣḥaf takes the page and the translation reader
            // the ayah, and a marker pinned in one reader still lands in
            // the other after the mode has been switched.
            // The khatmah's own door: this visit is the plan's, which is
            // what puts the done-marks in the header — see `readingSession`.
            onOpenKhatmah={target =>
              openSurah(target.surah, target.ayah, target.page, undefined, true)
            }
            onOpenReading={marker => openSurah(marker.surah, marker.ayah, marker.page)}
            // A shortcut is the bookmark, opened: the visit is its, as from
            // the list.
            onOpenBookmark={b => openSurah(b.surah, b.ayah, b.page, b.id)}
            onOpenQuran={() => {}}
          />
        </View>
      ) : null}

      {/* Said where it lands: this card is the user's place in the mushaf,
          and the whole point of sync is that the place follows them. Shows
          only until sync works or they wave it away — see SyncHint. */}
      <SyncHint place="quran" />

      {/* The khatmah's row, or — with no plan — the two buttons that lead
          to a khatmah and to Tilāwah. The card itself is its own page now;
          see `KhatmahEntry`. */}
      <KhatmahEntry />

      {/* Tilāwah, as a row under the khatmah — what is playing (or would
          play), play/pause, next surah; the row opens the player. Only
          beside a live plan: without one it is the half-row above. */}
      {plan ? <TilawahRow /> : null}

      {/* Hifz (#121): a door until something is by heart, then the day's
          revision — the portions due, ticked off here. See `HifzEntry`. */}
      <HifzEntry />

      {/* Verse of the day (QR-23).

          CLOSED TO BEGIN WITH, and the reader's choice is remembered.

          It was four to six lines of Arabic and tafsir sitting between
          someone and the surah list they opened the tab for, every single
          time — and a screen you scroll past the same block on every day
          is one whose top you stop reading. Collapsed, the row still
          carries the reference, which is the part that makes anyone want
          to open it. */}
      {votdOn && votdArabic ? (
        <View
          style={[
            styles.votdCard,
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: votdOpen }}
            accessibilityLabel={t('quran.verseOfDay', 'Verse of the day')}
            onPress={() => setQuranPrefs({ verseOfDayOpen: !votdOpen })}
            style={styles.votdHeaderRow}>
            <Text style={[styles.votdLabel, { color: palette.muted }]}>
              {t('quran.verseOfDay', 'Verse of the day')}
            </Text>
            <View style={styles.votdHeaderEnd}>
              <Text style={[styles.votdRef, { color: palette.accentSolid }]}>
                {`${votdSurah?.romanized ?? ''} ${votdRef.surah}:${votdRef.ayah}`}
              </Text>
              <Text style={[styles.votdChevron, { color: palette.muted }]}>
                {votdOpen ? '⌃' : '⌄'}
              </Text>
            </View>
          </Pressable>
          {votdOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('quran.openInReader', 'Open in the reader')}
            onPress={() =>
              openSurah(
                votdRef.surah,
                votdRef.ayah,
                findPageForAyah(votdRef.surah, votdRef.ayah, listRiwayah),
              )
            }>
          {/* Row 1: the ayah. Row 2: translation or tafsir. */}
          <Text
            numberOfLines={2}
            style={[styles.votdArabic, { color: palette.text }]}>
            {votdArabic}
          </Text>
          {votdMode === 'tafsir' ? (
            <>
              <Text
                numberOfLines={votdExpanded ? undefined : 4}
                style={[styles.votdTranslation, { color: palette.muted }]}>
                {votdTafsir ??
                  t(
                    'quran.tafsirUnavailable',
                    'Tafsir unavailable — connect to the internet once to download it.',
                  )}
              </Text>
              {votdTafsir && votdTafsir.length > 220 ? (
                // Own Pressable — claims the touch so the card's open-in-reader
                // press doesn't also fire when expanding the tafsir.
                <Pressable
                  hitSlop={6}
                  accessibilityRole="button"
                  onPress={() => setVotdExpanded(v => !v)}>
                  <Text style={[styles.votdShowMore, { color: palette.accentSolid }]}>
                    {votdExpanded
                      ? t('quran.showLess', 'Show less')
                      : t('quran.showMore', 'Show more')}
                  </Text>
                </Pressable>
              ) : null}
            </>
          ) : votdTranslation ? (
            <Text
              numberOfLines={3}
              style={[styles.votdTranslation, { color: palette.muted }]}>
              {votdTranslation}
            </Text>
          ) : null}
          </Pressable>
          ) : null}
          {votdOpen ? (
            // The reader's share, here too (2026-12-16): the text, with the
            // tafsir, as an image, or several ayahs. It offered only a card.
            <Pressable
              accessibilityRole="button"
              hitSlop={6}
              onPress={() => setVotdShareOpen(true)}
              testID="quran-votd-share">
              <Text style={[styles.votdShowMore, { color: palette.accentSolid }]}>
                {t('common.share', 'Share')}
              </Text>
            </Pressable>
          ) : null}
          <ChoiceSheet
            visible={votdShareOpen}
            onClose={() => setVotdShareOpen(false)}
            title={t('common.share', 'Share')}
            subject={votdReference}
            choices={[
              {
                id: 'text',
                title: t('quran.shareAsText', 'Share the text'),
                subtitle: t('quran.shareAsTextHelp', 'The ayah, your translation and the reference'),
                onPress: () => void shareVotdText(),
              },
              {
                id: 'tafsir',
                title: t('quran.shareWithTafsir', 'Share with the tafsir'),
                subtitle: t('quran.shareWithTafsirHelp', {
                  defaultValue: 'The ayah and {{edition}}, instead of the translation',
                  edition: votdTafsirEdition?.label ?? '',
                }),
                onPress: () => void shareVotdWithTafsir(),
              },
              ...(DAILY_CARDS && PICTURE_SHARING
                ? [
                    {
                      id: 'image',
                      title: t('quran.shareAsImage', 'Share as image'),
                      // The day's card shows the day's whole passage, as "Make a card" did.
                      subtitle: t('dailyCard.makeCard'),
                      onPress: () => navigation.navigate('CardEditor', { subject: dailyAyahCardSubject(listRiwayah) }),
                    },
                  ]
                : []),
              {
                id: 'range',
                title: t('quran.shareRange', 'Several ayahs'),
                subtitle: t('quran.shareRangeHelp', {
                  defaultValue: 'From this ayah on in {{surah}}, to share or to copy',
                  surah: votdSurah?.romanized ?? '',
                }),
                onPress: () => setVotdRangeOpen(true),
              },
            ]}
          />
          <ShareAyahRangeSheet
            visible={votdRangeOpen}
            onClose={() => setVotdRangeOpen(false)}
            surah={votdRef.surah}
            ayah={votdRef.ayah}
            riwayah="hafs"
            edition={edition}
          />
        </View>
      ) : null}


      {/* Search (QR-22) + go-to-page (v2.8.5), both BEHIND their glyphs.

          The field used to sit open across the screen whether or not
          anyone was searching — a permanent row of chrome above the list
          it filters. It is one tap now, and the tap puts the cursor in it,
          which is the same number of touches as before for the person who
          actually came to search and one fewer row of furniture for
          everyone else.

          Go-to-page is here for the reason it always was: someone who
          knows they want page 440 had to open a surah first and find the
          jump control inside the reader. The mushaf is paginated; a page
          number is a first-class address and belongs on the screen that
          lists everything else you can address. */}
      {searchOpen ? (
      <View style={styles.searchRow}>
        <TextInput
          autoFocus
          value={query}
          onChangeText={setQuery}
          placeholder={t('quran.searchPlaceholder', 'Search surahs, ayahs, translation…')}
          placeholderTextColor={palette.mutedSolid}
          accessibilityLabel={t('quran.searchPlaceholder', 'Search surahs, ayahs, translation…')}
          clearButtonMode="while-editing"
          style={[
            styles.search,
            styles.searchGrow,
            {
              color: palette.text,
              backgroundColor: palette.card,
              ...cardEdgeStyle(palette),
            },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close', 'Close')}
          onPress={() => {
            setQuery('');
            setSearchOpen(false);
          }}
          style={[
            styles.pageJumpBtn,
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
          ]}>
          <Text style={[styles.pageJumpGlyph, { color: palette.muted }]}>
            ✕
          </Text>
        </Pressable>
      </View>
      ) : null}

      {/* Tabs (QR-11), with the two glyphs that open a field beside them. */}
      <View style={styles.tabsRow}>
      <View style={styles.tabsGrow}>
        <SegmentedControl
          accessibilityLabel={t('quran.tabSurah', 'Surah')}
          segments={[
            { key: 'surah', label: t('quran.tabSurah', 'Surah') },
            { key: 'juz', label: t('quran.tabJuz', 'Juz') },
            { key: 'bookmarks', label: t('quran.tabBookmarks', 'Bookmarks') },
          ]}
          value={tab}
          onChange={goToTab}
        />
      </View>
        {searchOpen ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(
              'quran.searchPlaceholder',
              'Search surahs, ayahs, translation…',
            )}
            onPress={() => setSearchOpen(true)}
            style={[
              styles.pageJumpBtn,
              { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
            ]}>
            <Text
              style={[styles.pageJumpGlyph, { color: palette.accentSolid }]}>
              ⌕
            </Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('quran.jumpToPage', 'Go to page')}
          onPress={() => {
            setPageJumpText('');
            setPageJumpVisible(true);
          }}
          style={[
            styles.pageJumpBtn,
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
          ]}>
          <Text style={[styles.pageJumpGlyph, { color: palette.accentSolid }]}>
            ⌗
          </Text>
        </Pressable>
      </View>
    </View>
  );

  /**
   * The rest of the header, for one page of the pager — the part under
   * the selector, which slides with that page's card.
   */
  const headerFor = (pageTab: Tab) => (
    <View
      style={[styles.headerWrap, listCap]}
      onLayout={e => {
        const h = e.nativeEvent.layout.height;
        setHeaderH(prev => (prev[pageTab] === h ? prev : { ...prev, [pageTab]: h }));
      }}>
      {/* What to read now, and what of the hifz to practise before it is
          due (ReadRecommendations) — in the place of the "Often read" row,
          whose Al-Kahf and Al-Mulk (issue #23) it always holds. Only on
          the surah tab, and only while nothing is being searched: they
          are a shortcut past the list, so above a list that is already
          narrowed they would be in the way. */}
      {pageTab === 'surah' && !query.trim() && results == null ? (
        <ReadRecommendations
          onRead={(surah, ayah) => openSurah(surah, ayah > 1 ? ayah : undefined)}
          // What is due today is its revision, from this door as from any:
          // only what is still ahead of its day is practice.
          onPractise={run => {
            const today = hifzDayOf(Date.now());
            reviewPortions(navigation, run.portions, !run.portions.some(p => overdueBy(p, today) >= 0));
          }}
        />
      ) : null}

      {/* Manage downloads (v2.7.28), and beside it the way to a second
          muṣḥaf.
          
          Both land on the same screen. "Manage downloads" is where you go
          when you already know something is on the device; nobody reads it
          as "and here is how to read Warsh", which is a feature that
          otherwise has no door on the screen it belongs to. The riwayah
          link is shown only when there is a riwayah to offer at all — a
          build that knows one recitation should not advertise a picker. */}
      <View style={styles.downloadsRow}>
        {/* Sync, once it is set up — it used to sit in the title bar. */}
        <SyncHeaderButton />
        {riwayahOffered && !IS_WEB_APP ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(
              'downloads.riwayat',
              'Reading traditions',
            )}
            onPress={() => navigation.navigate('SettingsDownloads')}
            style={styles.downloadsLink}>
            <Text
              style={{
                color: palette.accentSolid,
                fontSize: TYPE.label.fontSize,
                fontWeight: '500',
              }}>
              {t('downloads.riwayat', 'Reading traditions')} ›
            </Text>
          </Pressable>
        ) : null}
        {/* The tajwīd colours' door, beside the riwayah's: both are ways
            to read the same book differently, and the guide is what
            makes the colours worth turning on. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('tajweed.title', 'Tajweed colours')}
          onPress={() => navigation.navigate('QuranTajweed')}
          style={styles.downloadsLink}>
          <Text
            style={{
              color: palette.accentSolid,
              fontSize: TYPE.label.fontSize,
              fontWeight: '500',
            }}>
            {t('tajweed.title', 'Tajweed colours')} ›
          </Text>
        </Pressable>
        {IS_WEB_APP ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('downloads.title', 'Manage downloads')}
            onPress={() => navigation.navigate('SettingsDownloads')}
            style={styles.downloadsLink}>
            <Text
              style={{ color: palette.muted, fontSize: TYPE.label.fontSize, fontWeight: '400' }}>
              {t('downloads.title', 'Manage downloads')} ›
            </Text>
          </Pressable>
        )}
      </View>

      {rootHit && query.trim() !== '' ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('QuranRoot', { root: rootHit.root })}
          style={({ pressed }) => [
            styles.resultRow,
            styles.rootRow,
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
            pressed ? { opacity: 0.6 } : null,
          ]}>
          <Text style={[styles.rootRowLabel, { color: palette.accentSolid }]}>
            {`${t('wordStudy.root', { root: isolate(spacedRoot(rootHit.root)), defaultValue: 'Root {{root}}' })} · ${t(
              'wordStudy.rootPlaces',
              { count: rootHit.n, defaultValue: '{{count}} places' },
            )}`}
          </Text>
          <Text style={[styles.rootRowLabel, { color: palette.accentSolid }]}>{layoutRtl ? '‹' : '›'}</Text>
        </Pressable>
      ) : null}

      {/* Full-text results */}
      {results != null ? (
        <View style={styles.resultsWrap}>
          <Text style={[styles.resultsLabel, { color: palette.muted }]}>
            {t('quran.searchResults', {
              defaultValue: '{{count}} ayah matches',
              count: results.length,
            })}
          </Text>
          {results.map(r => (
            <Pressable
              key={`${r.surah}:${r.ayah}`}
              accessibilityRole="button"
              accessibilityLabel={`${findSurah(r.surah)?.romanized ?? ''} ${r.surah}:${r.ayah}`}
              onPress={() => openSurah(r.surah, r.ayah)}
              style={[
                styles.resultRow,
                { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
              ]}>
              <Text style={[styles.resultRef, { color: palette.accentSolid }]}>
                {`${findSurah(r.surah)?.romanized ?? ''} ${r.surah}:${r.ayah}`}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.resultArabic, { color: palette.text }]}>
                {r.arabic}
              </Text>
              {r.translation ? (
                <Text
                  numberOfLines={2}
                  style={[styles.resultTranslation, { color: palette.muted }]}>
                  {r.translation}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );

  // ── Rows per tab ────────────────────────────────────────────────────
  const renderSurahRow = ({
    item,
    index,
  }: {
    item: SurahIndex;
    index: number;
  }) => {
    const startPage = findPageForAyah(item.number, 1, listRiwayah);
    return (
      <Pressable
        // One row is every row: the three lines below are clamped, so the
        // measurement taken here holds for all 114.
        onLayout={
          index === 0
            ? e => setSurahRowH(e.nativeEvent.layout.height)
            : undefined
        }
        accessibilityRole="button"
        accessibilityLabel={`${item.number}. ${item.romanized} — ${t('quran.pageLabel', { page: startPage })}`}
        onPress={() => openSurah(item.number)}
        style={({ pressed }) => [
          styles.row,
          styles.nameRow,
          listCap,
          pressed && { backgroundColor: palette.controlBg },
        ]}>
        <RowLine palette={palette} />
        <View style={[styles.numberBadge, { backgroundColor: palette.accentBg }]}>
          <Text style={[styles.numberText, { color: palette.accent }]}>
            {item.number}
          </Text>
        </View>
        <View style={styles.rowText}>
          {/* One line each, so every row is the same height and the
              measured one above speaks for all of them. Nothing is lost:
              the whole of it is in the row's accessibility label. */}
          {!isArabic ? (
            <Text
              numberOfLines={1}
              style={[styles.romanized, { color: palette.text }]}>
              {item.romanized}
            </Text>
          ) : null}
          <Text
            numberOfLines={1}
            style={[styles.english, { color: palette.muted }]}>
            {isArabic ? '' : `${item.english} · `}
            {t('quran.ayahCount', { count: item.ayahCount })} ·{' '}
            {item.type === 'meccan' ? t('quran.meccan') : t('quran.medinan')}
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.pageHint, { color: palette.muted }]}>
            {t('quran.pageLabel', { page: startPage })}
          </Text>
        </View>
        <Text
          numberOfLines={1}
          // NO adjustsFontSizeToFit HERE — see the note above `arabic`.
          allowFontScaling={false}
          // A drawing of the header, not text — the row's own label names
          // the surah for screen readers.
          accessible={false}
          importantForAccessibility="no"
          // Each name at its own size — see `SURAH_NAME_SIZES`. The line
          // height is the base's, so the row is the same height either way.
          style={[
            styles.arabic,
            { color: palette.text, fontSize: surahNameSize(item.number) },
          ]}>
          {surahHeaderGlyph(item.number)}
        </Text>
      </Pressable>
    );
  };

  const renderJuzRow = ({ item, index }: { item: JuzRow; index: number }) => (
    <Pressable
      onLayout={
        index === 0 ? e => setJuzRowH(e.nativeEvent.layout.height) : undefined
      }
      accessibilityRole="button"
      accessibilityLabel={`${t('quran.juzLabel', { defaultValue: 'Juz {{juz}}', juz: item.juz })} — ${t('quran.pageLabel', { page: item.page })}`}
      onPress={() =>
        item.startSurah && openSurah(item.startSurah.number, undefined, item.page)
      }
      style={({ pressed }) => [
        styles.row,
        styles.nameRow,
        listCap,
        pressed && { backgroundColor: palette.controlBg },
      ]}>
      <RowLine palette={palette} />
      <View style={[styles.numberBadge, { backgroundColor: palette.accentBg }]}>
        <Text style={[styles.numberText, { color: palette.accent }]}>
          {item.juz}
        </Text>
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.romanized, { color: palette.text }]}>
          {t('quran.juzLabel', { defaultValue: 'Juz {{juz}}', juz: item.juz })}
        </Text>
        <Text style={[styles.english, { color: palette.muted }]}>
          {`${item.startSurah?.romanized ?? ''} · ${t('quran.pageLabel', { page: item.page })}`}
        </Text>
      </View>
      <Text
        numberOfLines={1}
        // NO adjustsFontSizeToFit HERE — see the note above `arabic`.
        allowFontScaling={false}
        accessible={false}
        importantForAccessibility="no"
        style={[
          styles.arabic,
          { color: palette.text },
          item.startSurah ? { fontSize: surahNameSize(item.startSurah.number) } : null,
        ]}>
        {item.startSurah ? surahHeaderGlyph(item.startSurah.number) : ''}
      </Text>
    </Pressable>
  );

  const bookmarks = useMemo(
    () =>
      [...quran.bookmarks].sort(
        (a, b) => a.surah - b.surah || a.ayah - b.ayah,
      ),
    [quran.bookmarks],
  );
  const starredRefs = useMemo(
    () =>
      quran.starred
        .map(k => {
          const [s, a] = k.split(':').map(Number);
          return { surah: s, ayah: a };
        })
        .filter(r => Number.isFinite(r.surah) && Number.isFinite(r.ayah))
        .sort((a, b) => a.surah - b.surah || a.ayah - b.ayah),
    [quran.starred],
  );

  const bookmarksEmpty = bookmarks.length === 0 && starredRefs.length === 0;

  const renderBookmarks = () => (
    <View style={[{ gap: SPACING.sm }, listCap]}>
      {bookmarksEmpty ? (
        <View
          style={[
            styles.row,
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
          ]}>
          <Text style={{ color: palette.muted, fontSize: TYPE.footnote.fontSize, flex: 1 }}>
            {t(
              'quran.noBookmarks',
              'No bookmarks yet — tap any ayah while reading to bookmark or star it.',
            )}
          </Text>
        </View>
      ) : null}
      {bookmarks.map(b => {
        const starred = quran.prefs.homeBookmarkId === b.id;
        return (
        <View
          key={b.id}
          style={[
            styles.bookmarkCard,
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
          ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${findSurah(b.surah)?.romanized ?? ''} ${b.surah}:${b.ayah}`}
          // A bookmark opened from here OWNS the visit, following or
          // not: a bookmark IS a kept place, so the marker has nothing
          // to add and everything to lose by trailing this reading —
          // see `recordReading`. Following decides whether the bookmark
          // itself walks along, not whose visit this is.
          onPress={() => openSurah(b.surah, b.ayah, b.page, b.id)}
          style={styles.bookmarkHead}>
          <View
            style={[
              styles.bookmarkDot,
              { backgroundColor: BOOKMARK_COLORS[b.color] },
            ]}
          />
          <View style={styles.rowText}>
            <Text style={[styles.romanized, { color: palette.text }]}>
              {`${findSurah(b.surah)?.romanized ?? ''} ${b.surah}:${b.ayah}`}
            </Text>
            <Text style={[styles.english, { color: palette.muted }]}>
              {t('quran.pageLabel', { page: b.page })}
              {` · ${
                b.follows
                  ? t('quran.followingOn', 'moves as you read')
                  : t('quran.followingOff', 'stays on this ayah')
              }`}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('quran.deleteBookmark', 'Delete bookmark')}
            hitSlop={10}
            onPress={() => removeBookmark(b.id)}
            style={styles.deleteBtn}>
            <Text style={[styles.deleteGlyph, { color: palette.muted }]}>
              ✕
            </Text>
          </Pressable>
        </Pressable>
        {/* What the bookmark does, per bookmark, where the bookmark is —
            not in a settings page nobody would look in for it. Three
            controls on their own line under the name, each named: a bare
            switch in a row says nothing about WHICH of the row's
            properties it holds.

            Follow — a fixed pin or a place that keeps itself (#54).
            Quran page — a row on the doors card at the top of this tab.
            The star — the khatmah's slot on Home, for one bookmark only,
            and only while there is no khatmah to fill it; the line under
            the list says so. */}
        <View style={[styles.bookmarkControls, { borderTopColor: palette.border }]}>
          <View style={styles.followControl}>
            <Text style={[styles.followLabel, { color: palette.muted }]}>
              {t('quran.followToggle', 'Follow')}
            </Text>
            <Switch
              accessibilityLabel={t('quran.bookmarkFollows', 'Follows your reading')}
              value={!!b.follows}
              onValueChange={next => setBookmarkFollows(b.id, next)}
              style={styles.followSwitch}
              trackColor={{ true: palette.accentSolid, false: solidColor(palette, 'border') }}
              thumbColor="#ffffff" // tokens-ok-line: a Switch thumb stays light in both states so it reads against an accent track
            />
          </View>
          <View style={styles.followControl}>
            <Text style={[styles.followLabel, { color: palette.muted }]}>
              {t('quran.shortcutToggle', 'Quran page')}
            </Text>
            <Switch
              accessibilityLabel={t(
                'quran.bookmarkShortcut',
                'Shown under Continue reading on the Quran page',
              )}
              value={!!b.shortcut}
              onValueChange={next => setBookmarkShortcut(b.id, next)}
              style={styles.followSwitch}
              trackColor={{ true: palette.accentSolid, false: solidColor(palette, 'border') }}
              thumbColor="#ffffff" // tokens-ok-line: a Switch thumb stays light in both states so it reads against an accent track
            />
          </View>
          <View style={styles.bookmarkControlsSpacer} />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: starred, disabled: plan != null }}
            accessibilityLabel={
              starred
                ? t('quran.homeBookmarkOff', 'Take off the Home screen')
                : t('quran.homeBookmarkOn', 'Show on the Home screen')
            }
            disabled={plan != null}
            hitSlop={8}
            onPress={() => setHomeBookmark(starred ? null : b.id)}
            style={[
              styles.starBtn,
              { borderColor: starred ? palette.accentSolid : palette.border },
              starred && { backgroundColor: palette.accentBg },
              plan != null && styles.starDisabled,
            ]}>
            <Text
              style={[
                styles.starGlyph,
                { color: starred ? palette.accentSolid : palette.muted },
              ]}>
              {starred ? '★' : '☆'}
            </Text>
            <Text
              style={[
                styles.followLabel,
                { color: starred ? palette.accentSolid : palette.muted, marginBottom: 0 },
              ]}>
              {t('quran.homeBookmarkLabel', 'Home')}
            </Text>
          </Pressable>
        </View>
        </View>
        );
      })}
      {bookmarks.length > 0 ? (
        <Text style={[styles.bookmarksHelp, { color: palette.muted }]}>
          {plan
            ? t(
                'quran.homeBookmarkHelpKhatmah',
                'Quran page puts a bookmark under Continue reading at the top of this page. The star puts one bookmark on the Home screen where Continue khatmah is — it is off while a khatmah is running.',
              )
            : t(
                'quran.homeBookmarkHelp',
                'Quran page puts a bookmark under Continue reading at the top of this page. The star puts one bookmark on the Home screen, in the place a khatmah would take; only one bookmark can have it.',
              )}
        </Text>
      ) : null}
      {starredRefs.length > 0 ? (
        <Text style={[styles.starredHeading, { color: palette.muted }]}>
          {t('quran.starred', 'Starred')}
        </Text>
      ) : null}
      {starredRefs.map(r => (
        <Pressable
          key={`${r.surah}:${r.ayah}`}
          accessibilityRole="button"
          accessibilityLabel={`${findSurah(r.surah)?.romanized ?? ''} ${r.surah}:${r.ayah}`}
          onPress={() => openSurah(r.surah, r.ayah)}
          style={[
            styles.row,
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
          ]}>
          <Text style={{ color: palette.accentSolid, fontSize: TYPE.body.fontSize }}>★</Text>
          <View style={styles.rowText}>
            <Text style={[styles.romanized, { color: palette.text }]}>
              {`${findSurah(r.surah)?.romanized ?? ''} ${r.surah}:${r.ayah}`}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('quran.removeStar', 'Remove star')}
            hitSlop={10}
            onPress={() => toggleStar(r.surah, r.ayah)}
            style={styles.deleteBtn}>
            <Text style={[styles.deleteGlyph, { color: palette.muted }]}>
              ✕
            </Text>
          </Pressable>
        </Pressable>
      ))}
    </View>
  );

  const gapColour = isDark ? palette.card : GAP_SHADE;

  /** One card of the pager: that tab's list, its own header on top. */
  const renderPage = (pageTab: Tab, inFront: boolean) => {
    const contentStyle = [
      styles.list,
      // The gap the shared top lies over, and enough length under any
      // list for the top to scroll fully away from it.
      { paddingTop: topH, paddingBottom: tabBarInset, minHeight: pagerH + topH },
      kb.contentPadding,
    ];
    // While searching, the field and its results live on the page in
    // front alone: one autoFocus field, one set of results.
    const listHeader = inFront || !searching ? headerFor(pageTab) : undefined;
    if (pageTab === 'surah') {
      return (
        <AnimatedFlatList<SurahIndex>
          automaticallyAdjustKeyboardInsets
          ref={pageRef.surah}
          {...tabBarScroll}
          onScroll={onListScroll.surah}
          scrollEventThrottle={16}
          data={[...filteredSurahs]}
          keyExtractor={s => String(s.number)}
          contentContainerStyle={contentStyle}
          contentInsetAdjustmentBehavior="never"
          ListHeaderComponent={listHeader}
          initialNumToRender={12}
          windowSize={7}
          renderItem={renderSurahRow}
          getItemLayout={itemLayoutFor(surahRowH, 'surah')}
        />
      );
    }
    if (pageTab === 'juz') {
      return (
        <AnimatedFlatList<JuzRow>
          automaticallyAdjustKeyboardInsets
          ref={pageRef.juz}
          {...tabBarScroll}
          onScroll={onListScroll.juz}
          scrollEventThrottle={16}
          data={shownJuz}
          keyExtractor={j => String(j.juz)}
          contentContainerStyle={contentStyle}
          contentInsetAdjustmentBehavior="never"
          ListHeaderComponent={listHeader}
          renderItem={renderJuzRow}
          getItemLayout={itemLayoutFor(juzRowH, 'juz')}
        />
      );
    }
    return (
      <AnimatedFlatList
        automaticallyAdjustKeyboardInsets
        ref={pageRef.bookmarks}
        {...tabBarScroll}
        onScroll={onListScroll.bookmarks}
        scrollEventThrottle={16}
        data={[0]}
        keyExtractor={() => 'bookmarks'}
        contentContainerStyle={contentStyle}
        contentInsetAdjustmentBehavior="never"
        ListHeaderComponent={listHeader}
        renderItem={renderBookmarks}
      />
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      {stripOn ? (
        <QuranDownloadStripView
          run={download}
          top={Math.max(0, pageTop - SPACING.md)}
        />
      ) : null}
      {/* SWIPE BETWEEN THE TABS — the pager; see `order` above. Locked
          while searching: the results belong to the page they were typed
          on, and the field must not slide away under the keyboard. */}
      <View
        style={styles.pagerArea}
        onLayout={e => {
          const w = Math.round(e.nativeEvent.layout.width);
          const h = Math.round(e.nativeEvent.layout.height);
          setPageW(prev => (prev === w ? prev : w));
          setPagerH(prev => (prev === h ? prev : h));
        }}>
        {/* The gap between the cards (`gapColour`): a shade off the page's own colour —
            deeper on a light page, lifted on a dark one (black has no
            deeper). */}
        <View
          pointerEvents="none"
          style={[styles.pagerGap, { backgroundColor: gapColour }]}
        />
        {pageW > 0 ? (
          <Animated.ScrollView
            ref={pagerRef}
            horizontal
            pagingEnabled
            style={styles.pager}
            scrollEnabled={!searching && !minimal}
            showsHorizontalScrollIndicator={false}
            bounces={false}
            overScrollMode="never"
            decelerationRate="fast"
            keyboardShouldPersistTaps="handled"
            contentOffset={{ x: openingX, y: 0 }}
            scrollEventThrottle={16}
            onScroll={onPagerScroll}
            onScrollBeginDrag={alignPages}
            onMomentumScrollEnd={e => onPagerSettled(e.nativeEvent.contentOffset.x)}>
            {order.map((pageTab, slot) => {
              const range = [(slot - 1) * pageW, slot * pageW, (slot + 1) * pageW];
              const inFront = pageTab === tab;
              return (
                <Animated.View
                  key={pageTab}
                  // Only the page in front is there for a screen reader.
                  importantForAccessibility={inFront ? 'auto' : 'no-hide-descendants'}
                  accessibilityElementsHidden={!inFront}
                  style={[
                    styles.page,
                    {
                      width: pageW,
                      direction: layoutRtl ? 'rtl' : 'ltr',
                      backgroundColor: palette.bg,
                      opacity: scrollX.interpolate({
                        inputRange: range,
                        outputRange: [CARD_DIM, 1, CARD_DIM],
                        extrapolate: 'clamp',
                      }),
                      transform: [
                        {
                          scale: scrollX.interpolate({
                            inputRange: range,
                            outputRange: [CARD_SCALE, 1, CARD_SCALE],
                            extrapolate: 'clamp',
                          }),
                        },
                      ],
                    },
                  ]}>
                  {renderPage(pageTab, inFront)}
                  {/* The card's shape — rounded corners and an edge — there only
                      while it is moving. Settled, the page is square and runs
                      to the edges of the screen like any other. (Drawn over
                      the page rather than as its borderRadius, which cannot
                      be animated on the native driver.) */}
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.pageChrome,
                      {
                        opacity: scrollX.interpolate({
                          inputRange: range,
                          outputRange: [1, 0, 1],
                          extrapolate: 'clamp',
                        }),
                      },
                    ]}>
                    <CardCorners bg={palette.bg} gap={gapColour} />
                    <View style={[styles.pageEdge, { borderColor: palette.border ?? palette.muted }]} />
                  </Animated.View>
                </Animated.View>
              );
            })}
          </Animated.ScrollView>
        ) : null}
        {/* The shared top, over the cards — see `topShift`. */}
        <GestureDetector gesture={topDrag}>
          <Animated.View
            onLayout={e => {
              const h = Math.round(e.nativeEvent.layout.height);
              setTopH(prev => (prev === h ? prev : h));
            }}
            style={[
              styles.topOverlay,
              {
                paddingTop: listTop + LIST_PADDING,
                backgroundColor: palette.bg,
                transform: [{ translateY: topShift }],
              },
            ]}>
            {topHeader}
          </Animated.View>
        </GestureDetector>
      </View>



      {/* Go to page (v2.8.5) — same shape as the reader's own jump sheet,
          reached from the index instead of from inside a surah. */}
      <Modal
        visible={pageJumpVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPageJumpVisible(false)}>
        <Pressable
          style={[styles.menuBackdrop, { backgroundColor: palette.overlay }]}
          accessibilityLabel={t('common.close', 'Close')}
          onPress={() => setPageJumpVisible(false)}
        />
        <View
          style={[
            styles.menuCard,
            { backgroundColor: palette.card },
            // Top-anchored, so padding cannot lift it. Re-anchoring to
            // `bottom` puts the card just above the keyboard rather than
            // leaving an autoFocus field underneath it — a Modal on
            // Android does not resize. See useKeyboardInset.
            keyboardInset > 0
              ? { bottom: keyboardInset + SPACING.xl }
              : styles.menuCardResting,
            // Wide or held as a book: the card keeps to the sheet's edges.
            { left: 24 + sheetEdges.left, right: 24 + sheetEdges.right }, // rtl-safe: physical edges
          ]}>
          <Text style={[styles.menuTitle, { color: palette.text }]}>
            {t('quran.jumpToPage', 'Go to page')}
          </Text>
          <TextInput
            value={pageJumpText}
            onChangeText={setPageJumpText}
            keyboardType="number-pad"
            autoFocus
            maxLength={3}
            accessibilityLabel={t('quran.jumpToPage', 'Go to page')}
            placeholder={`1–${totalPagesForRiwayah(listRiwayah)}`}
            placeholderTextColor={palette.mutedSolid}
            style={[
              styles.customDaysInput,
              { color: palette.text, borderColor: palette.border },
            ]}
            onSubmitEditing={() => goToPage(pageJumpText)}
          />
          <View style={styles.customDaysRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.cancel', 'Cancel')}
              onPress={() => setPageJumpVisible(false)}
              style={styles.menuCancel}>
              <Text style={{ color: palette.muted, fontWeight: '400' }}>
                {t('common.cancel', 'Cancel')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('quran.jumpToPage', 'Go to page')}
              onPress={() => goToPage(pageJumpText)}
              style={styles.menuCancel}>
              <Text style={{ color: palette.accentSolid, fontWeight: '500' }}>
                {t('quran.goCta', 'Go')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

    </View>
  );
}

/**
 * The content container's own padding and the gap between its children.
 *
 * Named because `getItemLayout` has to add both to every offset — the
 * rows sit inside the padding and are separated by the gap — and a
 * stylesheet and an offset formula disagreeing about them is a scroll
 * indicator that lies by exactly one gap per row.
 */
const LIST_PADDING = 16;
/**
 * Zero: the surah, juz and bookmark rows are ROWS now, separated by an inset
 * hairline, not 114 cards separated by air (redesign-plan B.3.5). The
 * header keeps its own gap below (`HEADER_GAP`), which `itemLayoutFor`
 * accounts for since `onLayout` heights exclude margins.
 */
const LIST_GAP = 0;
const HEADER_GAP = 12;

const styles = StyleSheet.create({
  root: { flex: 1 },
  pagerArea: { flex: 1 },
  pagerGap: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  // Pinned left-to-right; each page sets the app's own direction.
  pager: { flex: 1, direction: 'ltr' },
  page: { flex: 1, overflow: 'hidden' },
  pageChrome: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  corner: { position: 'absolute', width: RADIUS.xl, height: RADIUS.xl },
  // Over the pager, full width so the cards slide out from under it.
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: LIST_PADDING,
    paddingBottom: SPACING.md,
  },
  topWrap: { gap: SPACING.md },
  pageEdge: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
  },
  list: { padding: LIST_PADDING, gap: LIST_GAP },
  // Center + cap the index column on iPad/Mac so surah rows stay readable.
  // Cap+center applied to the header and to EVERY row — NOT to the
  // FlatList contentContainerStyle. `alignSelf`/`maxWidth` on the content
  // container are ignored/pin to the flow-start edge, which under RTL
  // shoved the whole 720pt column against the RIGHT edge of a wide
  // window and left the other half empty (Mac audit, 2026-07-16).
  listWide: { maxWidth: 720, width: '100%', alignSelf: 'center' as const },
  headerWrap: { gap: SPACING.md, marginBottom: HEADER_GAP },
  doorsCard: { borderRadius: RADIUS.md, overflow: 'hidden' },
  khatmahCard: { padding: SPACING.lg, borderRadius: RADIUS.md, gap: SPACING.sm },
  khatmahTop: { flexDirection: 'row', justifyContent: 'space-between' },
  khatmahTitle: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  khatmahMeta: { fontSize: TYPE.label.fontSize, fontVariant: ['tabular-nums'] },
  // A row, because a track carries TWO fills: the reading itself, and
  // the gold that is reading done past the day's portion.
  khatmahTrack: {
    flexDirection: 'row',
    height: 6,
    borderRadius: RADIUS.xs,
    overflow: 'hidden',
  },
  khatmahFill: { height: '100%' },
  khatmahFillExtra: { opacity: 0.45 },
  khatmahMore: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  khatmahMoreGlyph: { fontSize: TYPE.title3.fontSize, fontWeight: '500', lineHeight: 20 },
  khatmahDayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  khatmahDayLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  // Five chips — three durations, a date, custom — and a phone's card is
  // not five chips wide: "Custom…" ran off the right edge of the card
  // (reported 2026-09-25). They wrap onto a second line instead.
  khatmahChips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  votdCard: { padding: SPACING.md, borderRadius: RADIUS.md, gap: SPACING.sm },
  votdLabel: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
  },
  votdArabic: {
    fontSize: TYPE.title3.fontSize,
    lineHeight: 40,
    textAlign: 'right',
    writingDirection: 'rtl',
    ...arabicTextStyle('quran'),
    ...NO_TEXT_SELECTION,
  },
  votdTranslation: { fontSize: TYPE.footnote.fontSize, lineHeight: 19 },
  votdShowMore: { fontSize: TYPE.label.fontSize, fontWeight: '500', marginTop: SPACING.xs },
  votdRef: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  /** The reference and the chevron travel together on the trailing edge. */
  votdHeaderEnd: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  votdChevron: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  companionCard: {
    padding: SPACING.lg,
    borderRadius: RADIUS.md,
  },
  companionCardRow: {
    marginTop: SPACING.sm,
  },
  votdEdition: { fontSize: TYPE.caption.fontSize, fontWeight: '400', flexShrink: 1 },
  votdCompanionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  votdBarDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  votdEditionSeg: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    flexShrink: 1,
  },
  votdHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  votdToggle: {
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  votdToggleSeg: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs },
  customDaysInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: TYPE.title3.fontSize,
    fontVariant: ['tabular-nums'],
    marginTop: SPACING.xs,
  },
  customFieldLabel: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
    marginTop: SPACING.md,
  },
  customDaysRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.lg,
    marginTop: SPACING.sm,
  },
  search: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    fontSize: TYPE.callout.fontSize,
  },
  searchRow: { flexDirection: 'row', alignItems: 'stretch', gap: SPACING.sm },
  searchGrow: { flex: 1 },
  pageJumpBtn: {
    width: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageJumpGlyph: { fontSize: TYPE.title2.fontSize, fontWeight: '500' },
  /** The three tabs, then the two glyphs that open a field. */
  tabsRow: { flexDirection: 'row', alignItems: 'stretch', gap: SPACING.sm },
  tabsGrow: { flex: 1 },
  resultsWrap: { gap: SPACING.sm },
  resultsLabel: { fontSize: TYPE.label.fontSize, fontWeight: '400', marginTop: 2 },
  resultRow: { padding: SPACING.md, borderRadius: RADIUS.md, gap: SPACING.xs },
  resultRef: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  rootRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rootRowLabel: { fontSize: TYPE.callout.fontSize, fontWeight: '500', flexShrink: 1 },
  resultArabic: {
    fontSize: TYPE.body.fontSize,
    lineHeight: 36,
    textAlign: 'right',
    writingDirection: 'rtl',
    ...arabicTextStyle('quran'),
    ...NO_TEXT_SELECTION,
  },
  resultTranslation: { fontSize: TYPE.label.fontSize, lineHeight: 17 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    gap: SPACING.md,
    position: 'relative',
  },
  // The inset hairline under a list row: starts where the text does.
  rowLine: {
    position: 'absolute',
    bottom: 0,
    start: 12 + 36 + 12,
    end: 0,
    height: StyleSheet.hairlineWidth,
  },
  numberBadge: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: { fontSize: TYPE.callout.fontSize, fontWeight: '500', fontVariant: ['tabular-nums'] },
  rowText: { flex: 1 },
  romanized: { fontSize: TYPE.body.fontSize, fontWeight: '400' },
  english: { fontSize: TYPE.label.fontSize, marginTop: 2 },
  pageHint: { fontSize: TYPE.caption.fontSize, marginTop: 2, fontVariant: ['tabular-nums'] },
  /**
   * The name as the muṣḥaf writes it — see surahHeaderGlyph.ts. Not text:
   * one drawn glyph per surah, at one size everywhere, and never shrunk
   * to fit.
   *
   * `adjustsFontSizeToFit` used to sit on both rows that draw this, as a
   * net for extreme font-scale settings. On iOS it turned two of the 114
   * names — Maryam and Al-Qāri'ah — into a 4pt speck, the same names on
   * every launch, while their neighbours drew correctly. Android and Mac
   * Catalyst were both fine.
   *
   * Why 4pt: on the new architecture that prop sends the text through
   * `NSTextStorage+FontScaling`, which binary-searches a scale and, when
   * the search ends without one, applies its initial
   * `lastRatioWhichFits = 0.02` — clamped to a hard-coded 4pt floor.
   * 34pt × 0.02 is 0.68pt, so 4pt is exactly what a name that "never fit"
   * comes out at, and `minimumFontScale` cannot raise that floor: iOS
   * reads `minimumFontSize` out of the paragraph attributes and only
   * Android forwards the scale prop (see BaseParagraphProps and
   * HostPlatformParagraphProps). The net had no floor on iOS at all.
   *
   * Why those two names and not the other 112 is a matter of the width
   * Yoga hands the view against what that file measures — a port of the
   * search run outside the app, over all 114 glyphs at the pixel-rounded
   * width, does NOT collapse any of them, so the trigger lives in the
   * real row and not in the glyphs. Which is the argument for not running
   * the search at all rather than for tuning its inputs.
   *
   * The drawing does not need the net. `flexShrink: 0` keeps its measured
   * width and the flexible left column gives way — which is what made the
   * multi-word names ("آل عمران") whole again — and `allowFontScaling`
   * off keeps a 310% text setting from growing a decorative glyph out of
   * its row while the row's own words, the ones being read, still grow.
   */
  /** Surah and juz rows are never mirrored — see SURAH_ROW_DIRECTION. */
  nameRow: SURAH_ROW_DIRECTION,
  arabic: {
    flexShrink: 0,
    ...surahHeaderStyle(),
  },
  bookmarkDot: { width: 14, height: 14, borderRadius: RADIUS.sm },
  deleteBtn: { paddingHorizontal: SPACING.sm, paddingVertical: SPACING.sm },
  bookmarkCard: { borderRadius: RADIUS.md },
  bookmarkHead: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    gap: SPACING.md,
  },
  bookmarkControls: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.lg,
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bookmarkControlsSpacer: { flex: 1 },
  starBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  starDisabled: { opacity: 0.4 },
  starGlyph: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  bookmarksHelp: { fontSize: TYPE.caption.fontSize, lineHeight: 17, paddingHorizontal: SPACING.xs },
  followSwitch: { marginStart: SPACING.xs },
  followControl: { alignItems: 'center' },
  followLabel: {
    fontSize: TYPE.caption.fontSize,
    fontWeight: '400',
    letterSpacing: 0.3,
    marginBottom: 1,
  },
  deleteGlyph: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  khatmahActions: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.xs },
  khatmahBtn: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  khatmahBtnLabel: { fontWeight: '500', fontSize: TYPE.footnote.fontSize },
  menuBackdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  menuCard: {
    position: 'absolute',
    // rtl-safe: a dialog pinned to both edges — symmetric, direction-agnostic
    left: 24,
    right: 24,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  // The vertical anchor is a style of its own, and the card takes exactly
  // one of the two. It cannot live in `menuCard` and be cancelled with
  // `{top: undefined}` when the keyboard lifts the card: an undefined
  // value is dropped rather than applied, so `top` survived, the card
  // was pinned at both edges, and it stretched into a tall pale box with
  // its buttons floating in the middle of it.
  menuCardResting: { top: '25%' },
  // The Khatmah options dialog: centred between the insets rather than
  // pinned — see its render site.
  menuCentre: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    // rtl-safe: symmetric on both edges, the same 24 the pinned cards use
    paddingHorizontal: 24,
  },
  menuCardCentred: {
    maxHeight: '100%',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  // Shrinks to its rows, and scrolls only when they outgrow the screen.
  menuRows: { flexGrow: 0, flexShrink: 1 },
  menuRowsContent: { gap: SPACING.md },
  menuTitle: { fontSize: TYPE.title3.fontSize, fontWeight: '500', marginBottom: SPACING.xs },
  menuRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  menuCancel: { alignItems: 'center', paddingVertical: SPACING.sm },
  downloadsLink: { paddingVertical: 2 },
  /** Tilāwah leads as a chip; the two plain links trail behind it. */
  downloadsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: SPACING.md,
  },
  starredHeading: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
    marginTop: SPACING.sm,
  },
});

/** Inside `ArabicUiScope`: Arabic and mirrored when Settings › Appearance asks for the Qur'an pages in Arabic. */
export const QuranScreen = withArabicUi(QuranScreenPage, 'QuranScreen', 'quran');

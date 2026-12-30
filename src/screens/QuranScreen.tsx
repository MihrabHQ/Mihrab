// hover-ok: list-row / settings-row / sheet pressables. Hover-state
// treatment would visually noise these dense surfaces; the touch
// feedback (pressed opacity / ripple) is the right affordance here.
/**
 * Quran index screen — Quran Reader v2
 * (docs/quran-reader-plan.md, QR-10/11/12/21/22/23).
 *
 * Three tabs: Surah / Juz / Bookmarks, plus search across surah names,
 * Arabic text (diacritic-insensitive) and the active translation.
 * Above the tabs, always in this order: what today asks for (`TodayCard`:
 * the khatmah's portion, the revision), the doors back into the book, the
 * listening row, a shelf that goes sideways (`QuranShelf`: the khatmah and
 * hifz not begun, hifz to practise, recommendations), and the ayah of the
 * day, one line until it is opened. What sits under each verse is chosen in
 * Settings → Quran and on any āyah.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation, useScrollToTop } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  type ScrollViewInstance,
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { afterInteractions } from '../utils/afterInteractions';
import { useTranslation } from 'react-i18next';
import { GestureDetector } from 'react-native-gesture-handler';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useKeyboardInset } from '../hooks/useKeyboardInset';
import { useKeyboardAwareScroll } from '../hooks/useKeyboardAwareScroll';
import { useKeyAction } from '../navigation/useKeyAction';
import { useAppPalette } from '../hooks/useAppPalette';
import { SegmentedControl } from '../components/ui';
import { ChoiceSheet } from '../components/ui/ChoiceSheet';
import { useBreakpoint } from '../responsive/breakpoints';
import { useAndroidSubScreenBack } from '../navigation/useAndroidSubScreenBack';
import type { RootStackParamList } from '../navigation/types';
import { findPageForAyah, pagesForRiwayah, totalPagesForRiwayah } from '../quran/pages';
import { hydrateRiwayahData, useRiwayahAvailability } from '../quran/riwayahData';
import { warmMushafLayout } from '../quran/mushafLayout';
import { RIWAYAT, resolveRiwayah } from '../quran/riwayat';
import { findSurah, type SurahIndex } from '../quran/quran';
import { useActiveEdition } from '../quran/useActiveEdition';
import {
  hydrateQuranState,
  useQuranState,
  BOOKMARK_COLORS,
} from '../quran/quranState';
import {
  removeBookmark,
  setBookmarkFollows,
  setBookmarkShortcut,
  setHomeBookmark,
  toggleStar,
} from '../quran/readerMarks';
import { SEARCH_LIMIT, type QuranSearchResult } from '../quran/search';
import { isolate, spacedRoot } from '../quran/wordStudy/labels';
import { SyncHint } from './sync/SyncHint';
import { cardEdgeStyle } from '../theme/chrome';
import { TYPE } from '../theme/typography';
import { surahHeaderGlyph, surahNameSize } from '../quran/surahHeaderGlyph';
import { useMinimalUi, useTabBarInset } from '../navigation/tabBarInset';
import { useTabPageTop } from '../navigation/useTabPageTop';
import { useSyncNow } from './sync/useSyncNow';
import { TilawahRow } from './quran/TilawahRow';
import { AyahOfDay } from './quran/AyahOfDay';
import { ContinueCard } from './quran/ContinueCard';
import { QuranDoors } from './quran/QuranDoors';
import { QuranShelf } from './quran/QuranShelf';
import { TodayCard } from './quran/TodayCard';
import { reviewPortions } from './quran/HifzEntry';
import { dayOf as hifzDayOf, overdueBy } from '../quran/hifz';
import { useTabBarScroll } from '../navigation/tabBarVisibility';
import { SPACING } from '../theme/tokens';
import { tajweedColoursShown } from '../quran/tajweed/tajweedSupport';
import { useSheetSides } from '../responsive/sheetSides';
import { IS_WEB_APP } from '../config/webApp';
import { solidColor } from '../theme/appPalette';
import { useConst } from '../hooks/useConst';
import { useKeepLatest } from '../hooks/useLatest';
import { useRenderClock } from '../hooks/useRenderClock';
import { withArabicUi } from '../i18n/ArabicUiScope';
import { ownSideAlign } from '../i18n/foreignText';
import {
  type JuzRow,
  GAP_SHADE,
  CardCorners,
  RowLine,
  LIST_PADDING,
  LIST_GAP,
  HEADER_GAP,
  TOP_END,
  styles,
} from './quran/quranScreenParts';
import { useQuranTabTop, type Tab, TABS } from './quran/useQuranTabTop';
import { useQuranTabRows } from './quran/useQuranTabRows';
import { useQuranTabTexts } from './quran/useQuranTabTexts';
import { surahMeaning } from '../quran/surahName';
import { ChevronIcon, CloseIcon, MoreIcon, SearchIcon, StarIcon } from '../theme/icons';
import { SPLIT_GAP, useSplit } from '../responsive/wideLayout';
import { useWindowSize } from '../responsive/windowSize';
import { useFontScale } from '../hooks/useFontScale';
import { segmentsFit } from '../components/ui/SegmentedControl';

/** A page that is not the one in front is a card, set back this far. */
const CARD_SCALE = 0.92;
const CARD_DIM = 0.55;
/** The lists report their offset on the native driver — the shared top follows it there. */
const AnimatedFlatList = Animated.FlatList;

const splitStyles = StyleSheet.create({
  panes: { flex: 1, flexDirection: 'row', alignSelf: 'center', gap: SPLIT_GAP },
  beside: { gap: SPACING.md, paddingBottom: SPACING.xl },
  tabsWrap: { flexWrap: 'wrap', justifyContent: 'flex-end' },
  tabsLine: { flexGrow: 1, flexShrink: 0, flexBasis: '100%' },
});

function QuranScreenPage() {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — resolveRiwayah() (pageCache); totalPagesForRiwayah() (pageCache)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  // The time as of this render, as a value the React Compiler sees change
  // (hooks/useRenderClock.ts): the clock read here directly is kept stale.
  const clock = useRenderClock();
  const quranWide = useBreakpoint() !== 'compact';
  const listCap = quranWide ? styles.listWide : null;
  // A wide window: the surahs in one column, and what is over them on a phone in the other.
  const split = useSplit();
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
  // The bar gets out of the way while reading — see tabBarVisibility.ts.
  const tabBarScroll = useTabBarScroll();
  const [pageJumpVisible, setPageJumpVisible] = useState(false);
  const [pageJumpText, setPageJumpText] = useState('');
  const { rootHit } = useQuranTabTexts({ query, setResults, edition, listRiwayah });
  // Not a preference: a stale query found in a field a day later is worse
  // than one tap.
  const [searchOpen, setSearchOpen] = useState(false);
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

  /** One āyah, looked for: the reader opens on it and shows which it is (#181). */
  const openAyah = (surahNumber: number, ayah: number) =>
    navigation.navigate('QuranSurah', { surahNumber, scrollToAyah: ayah, pointOut: true });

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

  const { filteredSurahs, shownJuz, doors, plan, layoutRtl } = useQuranTabRows({ query, listRiwayah, quran, clock });
  const arabicAlign = ownSideAlign(true, layoutRtl);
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
  const { alignPages, onListScroll, topShift, topDrag, dockDrag, dockShown, docked, dockUntil } = useQuranTabTop({ topH, foot: pagerH > 0 ? pagerH - tabBarInset : 0, tabRef, pageRefs, tabBarScroll, tab, listRef });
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
  /** Bring the list up from the dock: the selector to the top of the page, its rows under it. */
  const [tabsRowH, setTabsRowH] = useState(0);
  const reveal = (page: Tab) =>
    pageRefs.current[page]?.scrollToOffset({
      offset: Math.max(0, topH - tabsRowH - TOP_END - pageTop),
      animated: !reduceMotion,
    });
  const openSearch = useCallback(() => {
    setSearchOpen(true);
    // The cards above go, so the field is the first thing on the page.
    pageRefs.current[tab]?.scrollToOffset({ offset: 0, animated: false });
  }, [tab, pageRefs]);
  useKeyAction('find', openSearch);
  // The rest of what the page can do, behind one button.
  const [moreOpen, setMoreOpen] = useState(false);
  const sync = useSyncNow();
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
      if (next !== undefined && next !== tabRef.current) setTab(next);
    },
    [order, pageW],
  );
  const onPagerScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true }),
    [scrollX],
  );


  const [headerH, setHeaderH] = useState<Record<Tab, number>>({ surah: -1, juz: -1, bookmarks: -1 });
  const [surahRowH, setSurahRowH] = useState(0);
  const [juzRowH, setJuzRowH] = useState(0);
  // What was found stands off from the rows; nothing searched for, no gap.
  const headerGap = searching ? HEADER_GAP : 0;
  const itemLayoutFor = useCallback(
    (rowH: number, pageTab: Tab) =>
      // Measured: with nothing searched for it is there and has no height.
      headerH[pageTab] >= 0 && rowH > 0
        ? (_: unknown, index: number) => ({
            length: rowH,
            offset:
              topH + headerH[pageTab] + headerGap + index * (rowH + LIST_GAP),
            index,
          })
        : undefined,
    [headerH, topH, headerGap],
  );

  /**
   * The selector (QR-11), with search and the rest beside it. Drawn twice:
   * at the end of the top, where it belongs, and at the foot of the page
   * while that place is below the fold (`dockUntil`). From the dock every
   * press also brings the list up: that is what it is there for.
   */
  // With large text the three stand one under another and would take the foot of
  // the page, over the tab bar's names: then the page's own is the only one.
  const windowWidth = useWindowSize().width;
  const tabsStack = !segmentsFit(
    [t('quran.tabSurah', 'Surah'), t('quran.tabJuz', 'Juz'), t('quran.tabBookmarks', 'Bookmarks')],
    (split.on ? split.first : windowWidth) - 2 * SPACING.lg - 2 * (44 + SPACING.sm),
    useFontScale(),
  );
  const tabsRow = (dock: boolean) => (
    // In a narrow column the three have a line of their own, and search and the rest one under it.
    <View style={[styles.tabsRow, split.on && tabsStack && splitStyles.tabsWrap]}>
      <View style={[styles.tabsGrow, split.on && tabsStack && splitStyles.tabsLine]}>
        <SegmentedControl
          accessibilityLabel={t('quran.tabSurah', 'Surah')}
          testID={dock ? 'quran-dock-tabs' : undefined}
          segments={[
            { key: 'surah', label: t('quran.tabSurah', 'Surah') },
            { key: 'juz', label: t('quran.tabJuz', 'Juz') },
            { key: 'bookmarks', label: t('quran.tabBookmarks', 'Bookmarks') },
          ]}
          value={tab}
          onChange={
            dock
              ? next => {
                  goToTab(next);
                  reveal(next);
                }
              : goToTab
          }
        />
      </View>
      {searchOpen ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('quran.searchPlaceholder', 'Search surahs, ayahs, translation…')}
          onPress={openSearch}
          style={[styles.pageJumpBtn, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
          <SearchIcon size={20} color={palette.accentSolid} />
        </Pressable>
      )}
      {/* Go to page, sync, and the ways to read the same book differently:
          each wanted now and then, and together a row of links between the
          selector and the first surah. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('log.options', 'Options')}
        accessibilityState={{ busy: sync.busy }}
        testID={dock ? undefined : 'quran-more'}
        onPress={() => setMoreOpen(true)}
        style={[styles.pageJumpBtn, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
        {sync.busy ? (
          <ActivityIndicator size="small" color={String(palette.accentSolid)} />
        ) : (
          <MoreIcon size={20} color={palette.accentSolid} />
        )}
      </Pressable>
    </View>
  );

  /** What is worth having here and is not the list: over it on a phone, beside it in a wide window. */
  const cards = (
    <>
      {/* Once there is a place to keep: see `SyncHint`. */}
      <SyncHint
        place="quran"
        when={quran.lastRead != null || quran.bookmarks.length > 0 || plan != null || quran.hifz != null}
      />
      {/* THE SAME ORDER ALWAYS, whatever is running: what today asks for,
          the way back into the book, listening, and one row that goes
          sideways for everything else (`QuranShelf`). Only what is in them
          changes. */}
      <TodayCard
        khatmah={doors.khatmah}
        // The plan's own door: this visit is the plan's, which is what puts
        // the done-marks in the header — see `readingSession`.
        onOpenKhatmah={target => openSurah(target.surah, target.ayah, target.page, undefined, true)}
      />
      <ContinueCard
        state={doors}
        // Both the page and the ayah, whichever reader recorded the place:
        // the muṣḥaf takes the page and the translation reader the ayah, and
        // a marker pinned in one reader still lands in the other after the
        // mode has been switched.
        onOpenReading={marker => openSurah(marker.surah, marker.ayah, marker.page)}
        // A shortcut is the bookmark, opened: the visit is its, as from the list.
        onOpenBookmark={b => openSurah(b.surah, b.ayah, b.page, b.id)}
      />
      <TilawahRow />
      <QuranDoors
        onRecite={() => {
          const at = quran.lastRead;
          openSurah(at?.surah ?? 1, at?.ayah, at?.page);
        }}
      />
      <QuranShelf
        lines={split.on || undefined}
        onRead={(surah, ayah) => openSurah(surah, ayah > 1 ? ayah : undefined)}
        // What is due today is its revision, from this door as from any:
        // only what is still ahead of its day is practice.
        onPractise={run => {
          const today = hifzDayOf(Date.now());
          reviewPortions(navigation, run.portions, !run.portions.some(p => overdueBy(p, today) >= 0));
        }}
      />
      {/* One line, and the whole passage once opened: as it was left. */}
      <AyahOfDay riwayah={listRiwayah} roomy={split.on} />
    </>
  );

  /**
   * EVERYTHING DOWN TO THE TAB SELECTOR — shared by the three pages, and
   * not part of any of them. It is laid over the pager (see `topShift`)
   * and scrolls away with whichever list is in front, so the page reads
   * as it always did; but a swipe moves only what is under the selector.
   */
  const topHeader = (
    <View style={[styles.topWrap, listCap]}>
      {/* Out of the way while searching: under them the field and what it
          found lay behind the keyboard, on every phone. */}
      {searchOpen || split.on ? null : cards}

      {/* Search (QR-22), BEHIND its glyph.

          The field used to sit open across the screen whether or not
          anyone was searching — a permanent row of chrome above the list
          it filters. It is one tap now, and the tap puts the cursor in it,
          which is the same number of touches as before for the person who
          actually came to search and one fewer row of furniture for
          everyone else.

          Go-to-page (v2.8.5) is behind ⋯: the mushaf is paginated, a page
          number is a first-class address, and it belongs on the screen that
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
          <CloseIcon size={15} color={palette.muted} />
        </Pressable>
      </View>
      ) : null}

      <View onLayout={e => setTabsRowH(Math.round(e.nativeEvent.layout.height))}>{tabsRow(false)}</View>
    </View>
  );

  /**
   * The rest of the header, for one page of the pager — the part under
   * the selector, which slides with that page's card.
   */
  const headerFor = (pageTab: Tab) => (
    <View
      style={[styles.headerWrap, headerGap > 0 ? styles.headerFull : null, listCap]}
      onLayout={e => {
        const h = e.nativeEvent.layout.height;
        setHeaderH(prev => (prev[pageTab] === h ? prev : { ...prev, [pageTab]: h }));
      }}>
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
          <ChevronIcon size={13} color={palette.accentSolid} />
        </Pressable>
      ) : null}

      {/* Full-text results */}
      {/* None in the texts: nothing is said of it, a surah may still be found below. */}
      {results != null && results.length > 0 ? (
        <View style={styles.resultsWrap}>
          <Text style={[styles.resultsLabel, { color: palette.muted }]}>
            {results.length >= SEARCH_LIMIT
              ? t('quran.searchResultsFirst', { count: results.length, defaultValue: 'The first {{count}} ayahs that match' })
              : t('quran.searchResults', { count: results.length })}
          </Text>
          {results.map(r => (
            <Pressable
              key={`${r.surah}:${r.ayah}`}
              accessibilityRole="button"
              accessibilityLabel={`${findSurah(r.surah)?.romanized ?? ''} ${r.surah}:${r.ayah}`}
              onPress={() => openAyah(r.surah, r.ayah)}
              style={[
                styles.resultRow,
                { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
              ]}>
              <Text style={[styles.resultRef, { color: palette.accentSolid }]}>
                {`${findSurah(r.surah)?.romanized ?? ''} ${r.surah}:${r.ayah}`}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.resultArabic, { color: palette.text, textAlign: arabicAlign }]}>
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
        testID={`surah-${item.number}`}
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
            {isArabic ? '' : `${surahMeaning(item, i18n.language)} · `}
            {t('quran.ayahCount', { count: item.ayahCount })}
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.pageHint, { color: palette.muted }]}>
            {`${item.type === 'meccan' ? t('quran.meccan') : t('quran.medinan')} · ${t('quran.pageLabel', { page: startPage })}`}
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
          const [s = NaN, a = NaN] = k.split(':').map(Number);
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
            <CloseIcon size={15} color={palette.muted} />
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
            <StarIcon size={16} filled={starred} color={starred ? palette.accentSolid : palette.muted} />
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
          onPress={() => openAyah(r.surah, r.ayah)}
          style={[
            styles.row,
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
          ]}>
          <StarIcon filled size={16} color={palette.accentSolid} />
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
            <CloseIcon size={15} color={palette.muted} />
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
          // The first tap on a result opens it; it only put the keyboard away.
          keyboardShouldPersistTaps="handled"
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
          keyboardShouldPersistTaps="handled"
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
        keyboardShouldPersistTaps="handled"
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
      <View style={split.on ? [splitStyles.panes, { width: split.width }] : styles.root}>
      {/* SWIPE BETWEEN THE TABS — the pager; see `order` above. Locked
          while searching: the results belong to the page they were typed
          on, and the field must not slide away under the keyboard. */}
      <View
        // A width, never a `flexBasis`: the layout engine keeps the basis it
        // first worked out for a view, so in a window made wider the list had
        // the width of the narrower one, or, from one column, none at all.
        style={split.on ? { width: split.first } : styles.pagerArea}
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
                paddingTop: pageTop + LIST_PADDING,
                backgroundColor: palette.bg,
                transform: [{ translateY: topShift }],
              },
            ]}>
            {topHeader}
          </Animated.View>
        </GestureDetector>
        {/* The selector at the foot of the page, while its own place is
            below the fold — see `dockUntil`. */}
        {dockUntil > 0 && !searching && !tabsStack ? (
          <GestureDetector gesture={dockDrag}>
            <Animated.View
              pointerEvents={docked ? 'auto' : 'none'}
              accessibilityElementsHidden={!docked}
              importantForAccessibility={docked ? 'auto' : 'no-hide-descendants'}
              testID="quran-dock"
              style={[
                styles.dock,
                {
                  // Down behind the tab bar, which lets a little through:
                  // the page's own lines showed in it under the dock.
                  paddingBottom: TOP_END + tabBarInset,
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  shadowColor: palette.text,
                  opacity: dockShown,
                },
              ]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('quran.tabSurah', 'Surah')}
                hitSlop={{ top: 12, bottom: 4 }}
                onPress={() => reveal(tab)}
                style={styles.dockGrip}>
                <View style={[styles.dockBar, { backgroundColor: palette.mutedSolid }]} />
              </Pressable>
              <View style={listCap}>{tabsRow(true)}</View>
            </Animated.View>
          </GestureDetector>
        ) : null}
      </View>

        {split.on ? (
          <ScrollView
            testID="quran-beside"
            style={{ width: split.second, flexGrow: 0 }}
            contentContainerStyle={[splitStyles.beside, { paddingTop: pageTop + LIST_PADDING }]}
            contentInsetAdjustmentBehavior="never">
            {cards}
          </ScrollView>
        ) : null}
      </View>

      <ChoiceSheet
        visible={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={t('log.options', 'Options')}
        choices={[
          {
            id: 'page',
            title: t('quran.jumpToPage', 'Go to page'),
            onPress: () => {
              setPageJumpText('');
              setPageJumpVisible(true);
            },
          },
          ...(sync.ready ? [{ id: 'sync', title: t('sync.syncNow'), onPress: sync.run }] : []),
          // A second muṣḥaf, where there is one to offer: nobody reads
          // "Manage downloads" as the way to Warsh, though both land there.
          ...(riwayahOffered && !IS_WEB_APP
            ? [
                {
                  id: 'riwayat',
                  title: t('downloads.riwayat', 'Reading traditions'),
                  onPress: () => navigation.navigate('SettingsDownloads'),
                },
              ]
            : []),
          { id: 'tajweed', title: t('tajweed.title', 'Tajweed colours'), onPress: () => navigation.navigate('QuranTajweed') },
          ...(IS_WEB_APP
            ? []
            : [
                {
                  id: 'downloads',
                  title: t('downloads.title', 'Manage downloads'),
                  onPress: () => navigation.navigate('SettingsDownloads'),
                },
              ]),
        ]}
      />
      {sync.dialog}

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

/** Inside `ArabicUiScope`: Arabic and mirrored when Settings › Appearance asks for the Qur'an pages in Arabic. */
export const QuranScreen = withArabicUi(QuranScreenPage, 'QuranScreen', 'quran');

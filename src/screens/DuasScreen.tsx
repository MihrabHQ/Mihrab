// hover-ok: list-row / settings-row / sheet pressables. Hover-state
// treatment would visually noise these dense surfaces; the touch
// feedback (pressed opacity / ripple) is the right affordance here.
import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, Fragment, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  Animated,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type TextInputInstance,
} from 'react-native';
import { useScrollToTop } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useKeyAction } from '../navigation/useKeyAction';
import { SPLIT_GAP, useSplit } from '../responsive/wideLayout';
import { useWindowSize } from '../responsive/windowSize';
import { useAppPalette } from '../hooks/useAppPalette';
import { useBreakpoint } from '../responsive/breakpoints';
import { CenteredColumn } from '../responsive/CenteredColumn';
import { useAndroidSubScreenBack } from '../navigation/useAndroidSubScreenBack';
import { TabBackButton } from '../navigation/TabBackButton';
import {
  DUA_SECTIONS,
  duasByCategory,
  findDua,
  isDuaCategory,
  type Dua,
  type DuaCategory,
} from '../duas/duas';
import { cardEdgeStyle, inputChromeStyle } from '../theme/chrome';
import {
  BackToTopButton,
  Button,
  Group,
  Row,
  SegmentedControl,
  TextSizeStepper,
  useBackToTop,
} from '../components/ui';
import { ChevronIcon, CloseIcon, ListIcon, MoreIcon, SearchIcon, ShareIcon, StarIcon } from '../theme/icons';
import { duaShareText, type DuaShareParts } from '../share/shareText';
import { ShareDuaSheet } from '../duas/ShareDuaSheet';
import { buildDuaIndex, searchDuas } from '../duas/duaSearch';
import { duaSourceLink, verseOf, type DuaVerse } from '../duas/duaSource';
import { sourceInArabic } from '../duas/duaSourceAr';
import { sourceParts } from '../duas/duaSourceParts';
import { partsOf, titleUnder, type DuaPart } from '../duas/duaParts';
import { DuaPartsBar } from '../duas/DuaPartsBar';
import { DuaHadith, DuaHadithGate, duaEntries, useDuaHadithMissing } from './hadith/DuaHadith';
import { useAdhkarNow } from '../duas/adhkarNow';
import { usePrayerSettingsOrDefaults } from '../context/PrayerSettingsContext';
import { QuranMeaning } from '../duas/QuranMeaning';
import { savedDuaIds, setDuaOrder, setDuaSaved } from '../hadith/hadithRecord';
import { arrange, moved, type DuaMove } from '../duas/duaOrder';
import { DuaOrderList } from '../duas/DuaOrderList';
import { countsOf, duaCounts, finishDuaGroup, forgetDuaPlace, setDuaCount, setDuaPlace, useDuaProgress } from '../duas/duaProgress';
import { useKeepLatest } from '../hooks/useLatest';
import { hapticCelebrate, hapticTick } from '../polish/haptics';
import { recordDhikrSet } from '../practice/practiceStore';
import { DuaFinished } from './duas/DuaFinished';
import { DuaFoot } from './duas/DuaFoot';
import { DuaListenButton, DuaListenNotice } from './duas/DuaListen';
import { DuaOptionsSheet } from './duas/DuaOptionsSheet';
import { useDuaReading } from './duas/useDuaReading';
import { useDuaSwipe } from './duas/useDuaSwipe';
import { updateHadithRecord, useHadithRecord } from '../hadith/hadithStore';
import { countKeyOf, partsDone, tapCount } from '../duas/duaCount';
import { TYPE, arabicTextStyle } from '../theme/typography';
import { READING_BASE, READING_BASE_DUA, READING_BASE_UNLEADED } from '../theme/readingText';
import { useReadingText } from '../hooks/useReadingText';
import { foreignText, ownSideAlign } from '../i18n/foreignText';
import { useLayoutRtl } from '../i18n/useLayoutRtl';
import {
  TITLE_BAND_MAX_FONT_SCALE,
  tabularNumeralStyle,
} from '../theme/textScale';
import { useTabBarInset } from '../navigation/tabBarInset';
import { useTabPageTop } from '../navigation/useTabPageTop';
import { useKeyboardInset } from '../hooks/useKeyboardInset';
import {
  hideTabBar,
  showTabBar,
  useTabBarScroll,
} from '../navigation/tabBarVisibility';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RADIUS, SPACING } from '../theme/tokens';
import { ProgressTrack } from '../quran/downloadsUi';
import { findSurah, loadSurah } from '../quran/quran';
import { surahName } from '../quran/surahName';

/** Each result is a whole card: more than this is not what anyone reads through. */
const RESULTS_MAX = 40;

/** A surah of the three Quls as the card shows it, read from the muṣḥaf. */
type SurahBody = { basmalah: string | null; arabic: string; translation: string };

const HADITH_AID = { part: 'hadith', label: 'nav.hadith' } as const;

/** Said through from the first to the last, at their time: read to the end, a set of the day's dhikr. */
const RECITED: ReadonlySet<string> = new Set<DuaCategory>(['morning', 'evening', 'sleep', 'afterPrayer']);
/** Counted out, the page is seen to be so before it goes on; */
const GO_ON_MS = 700;
/** and a tap too many, on the way to a hundred, neither skips the next dua nor counts it. */
const SETTLE_MS = 500;

/** Points of height under which a page is read in one column, whatever its width. */
const SHORT_BELOW = 480;

/** How near the top a part's heading is when the part is the one being read. */
const PART_REACHED = 80;

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arabicNumber = (n: number) =>
  String(n).replace(/\d/g, d => ARABIC_DIGITS[Number(d)] ?? d);

/**
 * The bundled text, laid out for reading aloud: the basmalah on a line of
 * its own (the files carry it at the front of ayah 1, as four words), then
 * the ayahs, each closed by its number. The meaning numbers its ayahs the
 * same way.
 */
export function surahBody(
  surah: number,
  arabic: ReadonlyArray<string>,
  translation: ReadonlyArray<string>,
): SurahBody | null {
  if (arabic.length === 0) return null;
  const ayahs = [...arabic];
  let basmalah: string | null = null;
  if (surah !== 1 && surah !== 9) {
    const words = (ayahs[0] ?? '').split(' ');
    if (words.length > 4) {
      basmalah = words.slice(0, 4).join(' ');
      ayahs[0] = words.slice(4).join(' ');
    }
  }
  return {
    basmalah,
    arabic: ayahs.map((a, i) => `${a} \uFD3F${arabicNumber(i + 1)}\uFD3E`).join(' '),
    translation: translation.map((tr, i) => `(${i + 1}) ${tr}`).join(' '),
  };
}

/** Said as often as it is to be: nothing left but the next one. */
function countedOut(dua: Dua, counts: Readonly<Record<string, number>>): boolean {
  if ((dua.repeat ?? 0) <= 1) return true;
  return dua.parts ? partsDone(dua, counts).every(Boolean) : (counts[dua.id] ?? 0) >= (dua.repeat ?? 0);
}

/**
 * Dua library screen — task #26.
 *
 * A vertical index of the categories; tapping one opens its
 * duas, and back returns to the index. Each dua row shows Arabic +
 * transliteration + translation + source + repeat count.
 *
 * The index replaced a horizontal strip of chips (#33) that could show
 * about four of the categories at a time, on the one screen in the app that
 * scrolled sideways.
 */
/**
 * Only what this screen needs from the navigator, and optional.
 *
 * Taken as a PROP rather than through `useNavigation()`: the hook throws
 * outside a NavigationContainer, and these screens are rendered bare in
 * the tests that cover their content. React Navigation passes this to
 * every screen component anyway, so the prop is the same object the hook
 * would have found — with the difference that a test can hand over a
 * fake one and assert what the header was told.
 */
type DuasScreenProps = {
  /** `mihrab://duas/evening` arrives here — #39. */
  route?: { params?: { category?: string } };
  /** Over the index only: the Dhikr tab's switcher. A category is a page of its own. */
  header?: ReactNode;
  navigation?: {
    setParams?: (params: { category?: string }) => void;
    /** Where a source opens: its ayah in the muṣḥaf, its hadith in the reader. */
    navigate?: (name: string, params: object) => void;
    isFocused?: () => boolean;
    /** Returns its own unsubscribe, which is what the effect cleans up. */
    addListener?: (event: 'focus', cb: () => void) => (() => void) | undefined;
  };
};

const splitStyles = StyleSheet.create({
  panes: { flex: 1, flexDirection: 'row', alignSelf: 'center', gap: SPLIT_GAP },
});

export function DuasScreen({ route, navigation, header }: DuasScreenProps = {}) {
  // Subscribe to width changes so future master-detail layouts pick up
  // the new breakpoint without a forced remount. iPad/Mac (#33) baseline.
  useBreakpoint();
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const readingText = useReadingText();
  const tabBarInset = useTabBarInset();
  const pageTop = useTabPageTop();
  // Results run on under the keyboard while the field is open.
  const keyboard = useKeyboardInset();
  // The bar gets out of the way while reading — see tabBarVisibility.ts.
  const tabBarScroll = useTabBarScroll();
  /**
   * Tapping the tab you are already on returns this screen to the top —
   * the standard idiom on both platforms, and the only way back up a
   * long page without a lot of swiping. `useScrollToTop` listens for
   * `tabPress` and acts only while this screen is focused, so pressing a
   * DIFFERENT tab still just navigates.
   */
  const scrollRef = useRef<ScrollViewInstance>(null);
  useScrollToTop(scrollRef);
  // Arabic readers don't need a Latin pronunciation guide or an English
  // meaning — they read the Arabic directly. Hide both supplementary
  // lines when the app language is Arabic so the row stays clean and
  // reverent.
  const isArabic = i18n.language === 'ar';
  const showTranslit = !isArabic;
  const showTranslation = !isArabic;
  /**
   * What every card shows, chosen once and kept. An aid that is not on for
   * every dua is a chip on each card, for the one dua it is wanted on.
   */
  const { settings, updateSettings } = usePrayerSettingsOrDefaults();
  const sayAll = showTranslit && settings.duaShowPronunciation;
  const meanAll = showTranslation && settings.duaShowTranslation;
  /** In every language: an Arabic reader's hadith is the Arabic one. */
  const hadithAll = settings.duaShowHadith;
  const hadithMissing = useDuaHadithMissing();
  /** Only what is shown on every dua, then: no button for the rest. */
  const buttons = !settings.duaHideButtons;
  /** The aids a card offers of its own: those that are not on for every dua. */
  const aids = [
    ...(showTranslit && !sayAll ? [{ part: 'say', label: 'duas.pronunciation' } as const] : []),
    ...(showTranslation && !meanAll ? [{ part: 'mean', label: 'quran.viewToggleTranslation' } as const] : []),
  ];
  /**
   * Both aids are Latin script, in every language the app speaks.
   *
   * The transliteration is Latin by definition — it is here FOR the
   * reader who cannot read the line above it. The meaning is English:
   * `duas.<id>.translation` is not in any locale file, so the
   * `defaultValue` below is what every reader gets. Neither is a thing
   * the reader's own direction should lay out, and for Urdu — mirrored,
   * and shown both — it did: the paragraphs hugged the right edge with a
   * ragged left one and their full stops came out at the start of the
   * line. Arabic readers are shown neither, so Urdu is the whole of it
   * today; asking the question properly keeps it right if a locale ever
   * gains its own translations.
   */
  // Android cuts what hangs below the last line, and a kasra under a deep
  // letter does (seen 2026-12-28, at every size): the room for it is padding.
  const duaText = readingText.style(READING_BASE_DUA);
  const duaSize = { ...duaText, paddingBottom: Math.round(duaText.fontSize / 3) };
  const latin = foreignText('en', i18n.language);
  // The right edge, in Arabic and Urdu too: a fixed `right` is mirrored there.
  const rtl = useLayoutRtl();
  const arabicAlign = ownSideAlign(true, rtl);
  // Forward is to the left on a mirrored page. A lone sign is not turned by
  // the text around it; the mark before it keeps any platform from doing so.
  const forward = rtl ? '\u200E\u2039' : '\u203A';
  /** A page in Arabic names the books in Arabic; any other, as they are written. */
  const inArabic = i18n.language.startsWith('ar');
  const sourceShown = (words: string) => {
    if (inArabic) return sourceInArabic(words);
    return `${latin.open}${words.charAt(0).toUpperCase()}${words.slice(1)}${latin.close}`;
  };
  const sourceSide = inArabic ? { textAlign: arabicAlign } : latin.style;
  /**
   * WHICH CATEGORY, OR NONE — and none is where the screen opens.
   *
   * The categories used to be a horizontal row of chips above the list.
   * Nineteen of them, and the row showed four: the rest existed only if
   * you thought to swipe sideways on the one screen in the app that
   * scrolled that way (#33). A reader cannot pick from a list they cannot
   * see, and "how many kinds of dua are in here" is the question the
   * screen is opened with.
   *
   * So `null` is the index — every category, one per row, scrolling the
   * way everything else does — and a category name opens that category.
   */
  const linked = route?.params?.category;
  const [finished, setFinished] = useState<DuaCategory | 'saved' | null>(null);
  /** The group is being put in the reader's own order: its titles, and no card. */
  const [ordering, setOrdering] = useState<DuaCategory | 'saved' | null>(null);
  const [selected, setSelected] = useState<DuaCategory | 'saved' | null>(
    isDuaCategory(linked) ? linked : null,
  );
  /**
   * A REMINDER OPENS ITS OWN CATEGORY — issue #39.
   *
   * The morning and evening adhkār reminders name a window of the day
   * and the duas that belong in it, and a tap used to land on whatever
   * screen was last open — the index at best, the Qur'an at worst. The
   * link carries the category now (`mihrab://duas/evening`), and this is
   * where it becomes the open page. The initial state above answers the
   * cold start, where the screen mounts with the param already on it;
   * this answers the app that was already running.
   *
   * The param is given back as soon as it is used. Without that, a
   * reader who taps tomorrow's reminder after walking back to the index
   * would get nothing: the value on the route would not have changed, so
   * nothing here would fire. Consuming it makes each tap a change.
   */
  useEffect(() => {
    if (!isDuaCategory(linked)) return;
    setSelected(linked);
    // Asked for again on its last page, or while it is put in order: to be read, then.
    setFinished(null);
    setOrdering(null);
    navigation?.setParams?.({ category: undefined });
  }, [linked, navigation]);
  /**
   * A window with no height to it (a phone on its side, a browser's strip) has
   * no room for a second column's bars over the dua: one column there, whose
   * page has the whole window, and a lower button under it.
   */
  const short = useWindowSize().height < SHORT_BELOW;
  const wide = useSplit();
  const split = short ? { ...wide, on: false } : wide;
  const beside = split.on;
  /**
   * A CATEGORY IS A PAGE OF ITS OWN. Inside one the tab bar goes away —
   * the reader went INTO something, and a row of tabs under a list of
   * duas said "you could be anywhere" about a place they had chosen —
   * and the list gets the bar's height. Back on the index it returns,
   * and leaving the tab shows it regardless (MainTabs' focus listener).
   */
  useEffect(() => {
    if (selected === null || beside) {
      showTabBar();
      return;
    }
    // Only from the page on show: a window made narrow, or a phone folded, on
    // Today left Today without its bar, for a group open on the page behind.
    if (navigation?.isFocused?.() ?? true) hideTabBar();
    /**
     * The navigator shows the bar as a tab takes focus, and that focus
     * arrives AFTER this screen has mounted when a reminder opened a
     * category directly (#39) — so the page came up with the bar over
     * it, which no tap from the index has ever done. The same applies
     * every time the reader leaves for another tab and comes back to a
     * category still open. Re-assert it where the focus lands rather
     * than trying to win the race at mount.
     */
    return navigation?.addListener?.('focus', hideTabBar);
  }, [selected, navigation, beside]);
  const insets = useSafeAreaInsets();
  /** Beside the groups the tabs may be under the page or down the window's side: there the home bar is what is under it. */
  const footInset = split.on ? Math.max(tabBarInset, insets.bottom) : insets.bottom;
  /**
   * WHAT THE PAGE HOLDS: the groups, or a list of duas — a group's, the
   * reader's own, or what a search found. A search is of the whole library,
   * from the index, and takes the groups' place while there is something in
   * the field.
   */
  const [query, setQuery] = useState('');
  const searchField = useRef<TextInputInstance>(null);
  const toSearch = useCallback(() => searchField.current?.focus(), []);
  useKeyAction('find', toSearch);
  const asked = useDeferredValue(query);
  /**
   * A WIDE WINDOW: the groups in one column, and the duas in the other. There
   * is always a group open then — the adhkār of the hour where none was chosen
   * — and a search finds in the second column what the groups stay beside.
   */
  const adhkarNow = useAdhkarNow(split.on || selected === null);
  const searching = (split.on || selected === null) && query.trim().length > 0;
  const open = split.on ? (searching ? null : selected ?? adhkarNow ?? 'morning') : selected;
  const index = useMemo(() => (searching ? buildDuaIndex((k, d) => t(k, d)) : null), [searching, t]);
  const record = useHadithRecord();
  const saved = useMemo(() => savedDuaIds(record).flatMap(id => findDua(id) ?? []), [record]);
  const savedIds = useMemo(() => new Set(saved.map(d => d.id)), [saved]);
  /** A long group in its parts, and the heading each part's first dua stands under. */
  const order = open === null ? undefined : record.duaOrder?.[open]?.[0];
  const parts = useMemo(
    () => (open === null || open === 'saved' ? null : partsOf(open)?.map(p => ({ ...p, duas: arrange(p.duas, order) })) ?? null),
    [open, order],
  );
  const headings = useMemo(() => {
    const of = new Map<string, { id: DuaPart['id']; first: boolean }>();
    for (const p of parts ?? []) p.duas.forEach((d, i) => of.set(d.id, { id: p.id, first: i === 0 }));
    return of;
  }, [parts]);
  const shown = useMemo<Dua[] | null>(() => {
    if (open === 'saved') return arrange(saved, order);
    if (parts) return parts.flatMap(p => p.duas);
    if (open !== null) return arrange(duasByCategory(open), order);
    return index ? searchDuas(asked, index).slice(0, RESULTS_MAX) : null;
  }, [open, parts, saved, index, asked, order]);
  /**
   * ONE AT A TIME: a group is read dua by dua, the bar saying how far, the
   * count and the way on under the thumb (a reader's letter, 2026-12-31). The
   * card is the list's own; a search's results are always a list. Where each
   * group was left is kept as the counts are, until it is finished.
   */
  const sorting = open !== null && ordering === open;
  const one = settings.duaOneAtATime && open !== null && !sorting && !!shown?.length;
  const progress = useDuaProgress();
  /** For as long as it is today's: a page left open over night is the next morning's to read. */
  const ended = one && finished === open && !!progress.done[open];
  /** Where the group was left, by its dua: another order moves nothing. */
  const left = open !== null && shown ? Math.max(0, shown.findIndex(d => d.id === progress.at[open]?.[0])) : 0;
  const at = one ? left : 0;
  const single = one && !ended ? shown[at] : undefined;
  const onMove = (id: string, to: DuaMove) => {
    if (open === null || !shown) return;
    // Within its part, where the group has them: the parts keep their places.
    const lists = parts?.map(p => p.duas.map(d => d.id)) ?? [shown.map(d => d.id)];
    const ids = lists.flatMap(list => (list.includes(id) ? moved(list, id, to) : list));
    void updateHadithRecord(r => setDuaOrder(r, open, ids, Date.now()));
    // Put in another order, it is read from its first.
    forgetDuaPlace(open);
  };
  /** The tap that counted a dua out goes on by itself, after a moment. */
  const goingOn = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quietUntil = useRef(0);
  const stay = () => {
    if (goingOn.current) clearTimeout(goingOn.current);
    goingOn.current = null;
  };
  // What was begun in one group is not the next one's: its step, its end, its putting in order.
  useEffect(
    () => () => {
      stay();
      setFinished(null);
      setOrdering(null);
    },
    [open],
  );
  /** Beside the groups, the hour's own is open unasked: once it is being read, the hour turning does not change it. */
  const hold = () => setSelected(open);
  const goTo = (to: number) => {
    stay();
    const dua = shown?.[to];
    if (open === null || !dua) return;
    hold();
    if (to === 0) forgetDuaPlace(open);
    else setDuaPlace(open, dua.id);
  };
  const onSave = useCallback((dua: Dua, on: boolean) => {
    void updateHadithRecord(r => setDuaSaved(r, dua.id, on, Date.now()));
  }, []);
  // The long lists here: a category is up to a dozen duas, each three
  // renderings tall once opened. Same arrow as Tilāwah's surah list.
  const scrollToTop = useCallback(
    () => scrollRef.current?.scrollTo({ y: 0, animated: true }),
    [],
  );
  const backToTop = useBackToTop(scrollToTop);
  const resetBackToTop = backToTop.reset;
  useEffect(() => {
    resetBackToTop();
  }, [open, resetBackToTop]);
  /**
   * A category opens at its first dua, and the index comes back where it
   * was left. Both are drawn in the one list, which keeps its place when
   * what is in it changes: a category near the foot of the index opened
   * several duas down, with nothing to say there were any above.
   */
  const indexY = useRef(0);
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ y: open === null && !split.on ? indexY.current : 0, animated: false });
  }, [open, split.on]);
  // The next dua is read from its top.
  useLayoutEffect(() => {
    if (one || sorting) scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [one, at, ended, sorting]);
  /** Where each part begins in the list, and the one being read. */
  const partY = useRef<Record<string, number>>({});
  const [partAt, setPartAt] = useState('');
  useEffect(() => {
    partY.current = {};
    setPartAt(parts?.[0]?.id ?? '');
  }, [parts]);
  const goToPart = (id: string) => {
    if (one) {
      goTo(shown.findIndex(d => headings.get(d.id)?.id === id));
      return;
    }
    const y = partY.current[id];
    if (y !== undefined) scrollRef.current?.scrollTo({ y, animated: true });
  };
  const followBackToTop = backToTop.onScroll;
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { y } = e.nativeEvent.contentOffset;
      if (selected === null && !split.on) indexY.current = y;
      // The part whose heading has come up to a third of a card from the top.
      const at = parts?.filter(p => (partY.current[p.id] ?? Infinity) <= y + PART_REACHED).pop();
      if (at) setPartAt(at.id);
      followBackToTop(e);
    },
    [selected, split.on, parts, followBackToTop],
  );
  /**
   * THE PAGE SAYS WHERE YOU ARE.
   *
   * There is no title bar on a tab any more, so the category a reader
   * opened is named by the page itself: a row at the top with the arrow
   * up to the index and the category's name, drawn only inside a
   * category. On the index the tab under the thumb already says "Duas",
   * and a second "Duas" over the list would say it twice.
   */
  /**
   * Back closes the category before it leaves the tab.
   *
   * Intercepted rather than deferred: deferring gives the press to the
   * system, and on a tab root that means leaving the app — from a
   * category, which is a screen the reader navigated INTO. One level at a
   * time is what back means everywhere else here.
   */
  useAndroidSubScreenBack(undefined, () => {
    if (sorting) {
      setOrdering(null);
      return true;
    }
    if (selected === null || split.on) {
      // A search is the page's own state too: back empties the field first.
      if (!query) return false;
      setQuery('');
      return true;
    }
    setSelected(null);
    return true;
  });
  // Per-dua tap-to-count state — task #94. Kept with the place each group was
  // left at (duaProgress.ts), so that an app closed half way costs nothing.
  const counts = useMemo(() => countsOf(progress), [progress]);
  /**
   * Which sections a reader has opened, keyed `<dua id>|<part>`.
   *
   * CLOSED TO BEGIN WITH. A category is up to a dozen duas and each was
   * showing Arabic, a Latin transliteration and an English translation at
   * once — three renderings of the same words, stacked, so the ONE you
   * came to read was never on screen by itself and the list took three
   * times the scrolling it needed. The Arabic is the dua; the other two
   * are aids, and an aid you have to scroll past is not aiding.
   *
   * Screen-lifetime state: the one dua a reader wants the pronunciation
   * of. What every card shows is a setting (`sayAll`, `meanAll`).
   */
  const [openParts, setOpenParts] = useState<Record<string, boolean>>({});
  /**
   * A DUA OF WHOLE SURAHS IS READ ONE SURAH AT A TIME.
   *
   * The three Quls were one card with their three opening lines run
   * together — the start of each surah and none of the rest, so a reader
   * reciting them had to go and find them in the muṣḥaf. Each is a
   * segment now, with its whole text, and the counter counts that surah
   * (or the set, where the set is what is repeated).
   */
  const [partSel, setPartSel] = useState<Record<string, number>>({});
  /** The surah chosen, or the first still to be counted: a set come back to goes on where it was. */
  const partOf = (dua: Dua, now = counts) => partSel[dua.id] ?? (dua.countEach ? Math.max(0, partsDone(dua, now).indexOf(false)) : 0);
  const [surahText, setSurahText] = useState<Record<number, SurahBody>>({});
  useEffect(() => {
    const wanted = new Set<number>();
    for (const d of shown ?? []) {
      for (const part of d.parts ?? []) wanted.add(part.surah);
    }
    let live = true;
    for (const n of wanted) {
      void loadSurah(n).then(loaded => {
        const body = loaded ? surahBody(n, loaded.arabic, loaded.translation) : null;
        if (live && body) setSurahText(prev => (prev[n] ? prev : { ...prev, [n]: body }));
      });
    }
    return () => {
      live = false;
    };
  }, [shown]);
  const togglePart = useCallback((key: string) => {
    setOpenParts(prev => ({ ...prev, [key]: !prev[key] }));
  }, []);

  /** One tap on a card's counter (the rules: src/duas/duaCount.ts — issue #120). */
  const onTap = (dua: Dua, partIndex: number) => {
    const now = duaCounts();
    const tap = tapCount(dua, partIndex, now);
    if (tap.step === 'none') return;
    if (open !== null) hold();
    void (tap.step === 'done' ? hapticCelebrate() : hapticTick());
    if (tap.step !== 'part') setDuaCount(tap.key, tap.count);
    setPartSel(prev => ({ ...prev, [dua.id]: tap.part }));
    if (!one || tap.step !== 'done' || !countedOut(dua, { ...now, [tap.key]: tap.count })) return;
    quietUntil.current = Date.now() + SETTLE_MS;
    if (!settings.duaAutoNext) return;
    quietUntil.current += GO_ON_MS;
    stay();
    const following = shown?.[at + 1];
    goingOn.current = setTimeout(() => {
      latest.current.onNext();
      // Nobody asked for it: a screen reader is told what is on the page now.
      if (following) AccessibilityInfo.announceForAccessibility(t(`duas.${following.id}.title`, { defaultValue: following.titleEn }));
    }, GO_ON_MS);
  };
  const onResetCount = (dua: Dua, key: string) => {
    stay();
    setDuaCount(key, 0);
    // A set starts again from its first surah.
    if (dua.parts && !dua.countEach) setPartSel(prev => ({ ...prev, [dua.id]: 0 }));
  };

  /**
   * Hand a dua to whatever the phone can send it with — issue #24.
   *
   * The title and translation are the LOCALIZED ones, the same strings
   * the card is showing: someone reading Mihrab in Turkish and sending a
   * dua to their mother is sending it in Turkish, not in the bundled
   * English that happens to be the fallback.
   *
   * The Arabic and the transliteration are the dua's own and are not
   * translated. The source is a citation: only a page in Arabic, where
   * its books have their own names, writes it otherwise.
   */
  const send = useCallback(
    async (dua: Dua, parts: DuaShareParts) => {
      try {
        await Share.share({
          message: duaShareText(
            {
              title: t(`duas.${dua.id}.title`, { defaultValue: dua.titleEn }),
              arabic: dua.arabic,
              transliteration: dua.transliteration,
              translation: t(`duas.${dua.id}.translation`, {
                defaultValue: dua.translation,
              }),
              source: inArabic ? sourceInArabic(dua.source) : dua.source,
            },
            parts,
          ),
        });
      } catch {
        /* the sheet was dismissed */
      }
    },
    [t, inArabic],
  );

  /**
   * ASK WHAT TO SEND, RATHER THAN SENDING EVERYTHING — issue #47.
   *
   * "If my system language is Arabic, I would normally want to share only
   * the Arabic text. I do not necessarily need the translated text to be
   * included automatically."
   *
   * The share used to be the whole card: title, Arabic, pronunciation,
   * meaning, source. That is the right body for some of the people a dua
   * gets sent to and the wrong one for the rest, and which it is depends
   * on the recipient — which is the one thing the app cannot know.
   *
   * The question is the app's own sheet rather than a platform dialog;
   * ShareDuaSheet's header says why. The source rides along whatever the
   * answer is — see shareText.ts.
   */
  const [sharing, setSharing] = useState<Dua | null>(null);
  const onShare = useCallback((dua: Dua) => setSharing(dua), []);

  // No manual header offset (v2.8.5).
  //
  // This screen used to add the navigation header's own height to the top
  // of the chips row. That was correct when Duas was a page pushed onto the
  // root stack, whose header is `headerTransparent` on iOS so the blur can
  // extend behind content: without the padding the chips rendered behind
  // the title bar and were invisible.
  //
  // Duas is a TAB now (design review 2e), and the tab navigator's header is
  // opaque — it already sits above the content rather than over it. The
  // padding therefore counted the header twice and left a header's worth of
  // empty band under the title on every platform.
  const choose = (to: DuaCategory | 'saved') => {
    setQuery('');
    setSelected(to);
  };
  /** Which dua a group was left at, counted from 1; 0 where it was not. */
  const placeIn = (group: DuaCategory) => {
    const id = progress.at[group]?.[0];
    if (!id) return 0;
    const mine = record.duaOrder?.[group]?.[0];
    const duas = partsOf(group)?.flatMap(p => arrange(p.duas, mine)) ?? arrange(duasByCategory(group), mine);
    return duas.findIndex(d => d.id === id) + 1;
  };
  /** The adhkar of the hour: done, left half way, or still to be read. */
  const nowAt = adhkarNow ? placeIn(adhkarNow) : 0;
  const nowSays =
    adhkarNow && progress.done[adhkarNow]
      ? `✓ ${t('duas.finished')}`
      : nowAt
        ? t('duas.continueAt', { n: nowAt, total: duasByCategory(adhkarNow!).length })
        : t('duas.forNow');
  /** Over the groups: the switcher, the search, what is for now and what is kept. */
  const top = (
    <>
      {split.on ? null : header}
        <View style={[styles.search, inputChromeStyle(palette), { backgroundColor: palette.card }]}>
          <SearchIcon size={18} color={palette.mutedSolid} />
          <TextInput
            ref={searchField}
            value={query}
            onChangeText={setQuery}
            placeholder={t('duas.searchPlaceholder')}
            placeholderTextColor={palette.muted}
            // An iPhone and a browser set a field from the left on a mirrored
            // page; in both `right` is the right (seen 2026-12-28). Android
            // follows the page by itself.
            style={[styles.searchInput, { color: palette.text }, rtl && Platform.OS !== 'android' && styles.searchInputRtl]}
            accessibilityLabel={t('duas.searchPlaceholder')}
            returnKeyType="search"
            autoCorrect={false}
            clearButtonMode="while-editing"
            testID="duas-search"
          />
          {Platform.OS !== 'ios' && query.length > 0 ? (
            <Pressable
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel={t('hadith.searchClear')}
              hitSlop={12}
              style={({ pressed }) => [styles.searchClear, { opacity: pressed ? 0.6 : 1 }]}
            >
              <CloseIcon size={16} color={palette.mutedSolid} />
            </Pressable>
          ) : null}
        </View>
      {(split.on || shown === null) && adhkarNow ? (
        <Group>
          <Row
            title={t(`duas.cat.${adhkarNow}`)}
            subtitle={nowSays}
            accessibilityLabel={`${t(`duas.cat.${adhkarNow}`)}. ${nowSays}`}
            onPress={() => choose(adhkarNow)}
            trailing={<Text style={[styles.categoryChevron, { color: palette.accentSolid }]}>{forward}</Text>}
            testID="duas-now"
          />
        </Group>
      ) : null}
      {(split.on || shown === null) && saved.length > 0 ? (
        <Group>
          <Row
            title={t('duas.saved')}
            accessibilityLabel={t('duas.saved')}
            onPress={() => choose('saved')}
            selected={split.on ? open === 'saved' : undefined}
            value={String(saved.length)}
            trailing={<Text style={[styles.categoryChevron, { color: palette.accentSolid }]}>{forward}</Text>}
          />
        </Group>
      ) : null}
    </>
  );
  /* ── THE INDEX ────────────────────────────────────────────
     Every category in five groups, each group one card
     with hairlines between its rows — the settings idiom this
     app already reads as "a set of related things", rather
     than two dozen floating slabs that read as a list of
     unrelated ones. The groups are navigational and live in
     `DUA_SECTIONS`; a test keeps them exhaustive, because a
     category that falls out of that table falls off the only
     screen that can reach it. */
  const sections = DUA_SECTIONS.map(section => (
  <View key={section.id} style={styles.section}>
    <Text
      style={[styles.sectionTitle, { color: palette.muted }]}
      maxFontSizeMultiplier={TITLE_BAND_MAX_FONT_SCALE}
    >
      {t(`duas.section.${section.id}`)}
    </Text>
    <Group>
      {section.categories.map(c => {
        const count = duasByCategory(c).length;
        return (
          <Row
            key={c}
            title={t(`duas.cat.${c}`)}
            accessibilityLabel={t(`duas.cat.${c}`)}
            onPress={() => choose(c)}
                selected={split.on ? open === c : undefined}
            // How many, because a row that only names a
            // category says nothing about whether it is
            // worth opening.
            value={progress.done[c] ? `✓ ${count}` : placeIn(c) ? `${placeIn(c)} / ${count}` : String(count)}
            trailing={
              <Text
                style={[
                  styles.categoryChevron,
                  { color: palette.accentSolid },
                ]}
              >
                {forward}
              </Text>
            }
          />
        );
      })}
    </Group>
  </View>
));
  const last = one && at === shown.length - 1;
  /** On to the next; after the last the group is done, written down, and its next reading begins at the first. */
  const onNext = () => {
    if (!one || open === null || ended) return;
    if (!last) {
      goTo(at + 1);
      return;
    }
    stay();
    const ids = new Set(shown.map(d => d.id));
    setPartSel(prev => Object.fromEntries(Object.entries(prev).filter(([id]) => !ids.has(id))));
    finishDuaGroup(open, ids);
    setFinished(open);
    void hapticCelebrate();
    if (RECITED.has(open)) void recordDhikrSet();
  };
  const onBack = () => {
    if (single && at > 0) goTo(at - 1);
  };
  const latest = useRef({ onNext });
  useKeepLatest(latest, { onNext });
  /** The big button under the page, and the space bar: a count while there is one to make, and then the next dua. */
  const onMain = () => {
    if (!single || Date.now() < quietUntil.current) return;
    if (countedOut(single, duaCounts())) onNext();
    else onTap(single, partOf(single));
  };
  const [sheetOpen, setSheetOpen] = useState(false);
  const covered = sheetOpen || sharing !== null;
  useKeyAction('count', onMain, single !== undefined && !covered);
  /** When the reader last turned the page: skipping quickly to the last dua is not finishing it. */
  const turned = useRef(0);
  const step = (by: 1 | -1) => {
    turned.current = Date.now();
    quietUntil.current = 0;
    if (by === 1) goTo(at + 1);
    else onBack();
  };
  const onSkip = () => {
    if (!last) step(1);
    else if (Date.now() - turned.current > SETTLE_MS) onNext();
  };
  const swipe = useDuaSwipe({ enabled: single !== undefined, first: at === 0, last, step });
  useDuaReading({
    on: single !== undefined,
    covered,
    beat: `${single?.id}|${single ? counts[countKeyOf(single, partOf(single))] ?? 0 : 0}`,
    onNext: () => (last ? undefined : step(1)),
    onBack: () => step(-1),
  });
  const optionsButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('duas.options')}
      hitSlop={6}
      onPress={() => setSheetOpen(true)}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? palette.controlBg : 'transparent' }]}
      testID="duas-options"
    >
      <MoreIcon size={22} color={palette.accentSolid} />
    </Pressable>
  );
  /**
   * Tap-to-count for a dua with a recommended repetition (×3, ×100): the
   * count over its target, a haptic on each tap, and a reset. On the card in
   * the list; under the page where one dua is read at a time (`DuaFoot`).
   */
  const counterOf = (dua: Dua) => {
    const partIndex = partOf(dua);
    const countKey = countKeyOf(dua, partIndex);
    const countNow = counts[countKey] ?? 0;
    const target = dua.repeat ?? 0;
    const onCount = () => onTap(dua, partIndex);
    return (
      <View style={styles.counterRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(
            'duas.tapToCount',
            'Tap to count',
          )}
          accessibilityValue={{
            now: countNow,
            min: 0,
            max: dua.repeat,
            text: `${countNow} / ${dua.repeat}`,
          }}
          onPress={onCount}
          style={[
            styles.counterBtn,
            {
              backgroundColor:
                countNow >= target
                  ? palette.accentBg
                  : palette.bg,
              borderColor:
                countNow >= target
                  ? palette.accent
                  : palette.border,
            },
          ]}
        >
          <Text
            style={[
              styles.counterValue,
              tabularNumeralStyle,
              { color: palette.text },
            ]}
          >
            {countNow}
          </Text>
          <Text
            style={[
              styles.counterTarget,
              { color: palette.muted },
            ]}
          >
            / {dua.repeat}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('tasbih.reset', 'Reset')}
          onPress={() => onResetCount(dua, countKey)}
          hitSlop={8}
          style={styles.counterReset}
        >
          <Text
            style={[
              styles.counterResetLabel,
              { color: palette.muted },
            ]}
          >
            {t('tasbih.reset', 'Reset')}
          </Text>
        </Pressable>
      </View>
    );
  };
  const cards = (single ? [single] : shown)?.map(dua => {
                const partIndex = partOf(dua);
                const part = dua.parts?.[partIndex];
                const body = part ? surahText[part.surah] : undefined;
                // Until the muṣḥaf's text is read in: the surah's opening.
                const arabicShown = part
                  ? body?.arabic ?? dua.arabic.split(' · ')[partIndex] ?? dua.arabic
                  : dua.arabic;
                const translitShown = part ? part.transliteration : dua.transliteration;
                const tabsDone = partsDone(dua, counts);
                const kept = savedIds.has(dua.id);
                const link = navigation?.navigate ? duaSourceLink(dua) : null;
                // The Qur'an has a translation in the reader's own language; a hadith's words have our English.
                const verse = i18n.language !== 'en' && dua.category === 'quran' ? verseOf(dua.source) : null;
                const { from, note, grades } = sourceParts(dua.source);
                // What of it is the Quran's can be heard: the surah on show, or the ayahs it is.
                const surahOn = part ? findSurah(part.surah) : undefined;
                const heard: DuaVerse | null = surahOn ? { surah: surahOn.number, from: 1, to: surahOn.ayahCount } : verseOf(dua.source);
                const title = t(`duas.${dua.id}.title`, { defaultValue: dua.titleEn });
                const heading = headings.get(dua.id);
                const headed = heading ? t(`duas.part.${heading.id}`) : '';
                const sayOpen = sayAll || (showTranslit && buttons && !!openParts[`${dua.id}|say`]);
                const meanOpen = meanAll || (showTranslation && buttons && !!openParts[`${dua.id}|mean`]);
                const entries = duaEntries(dua.id);
                const hadithOpen = entries.length > 0 && (hadithAll || (buttons && !!openParts[`${dua.id}|hadith`]));
                // Said once, there is nothing to count.
                const counted = (dua.repeat ?? 0) > 1;
                return (
                <Fragment key={dua.id}>
                {heading && (heading.first || one) ? (
                  <Text
                    accessibilityRole="header"
                    onLayout={e => {
                      partY.current[heading.id] = e.nativeEvent.layout.y;
                    }}
                    style={[styles.partTitle, { color: palette.text }]}
                    maxFontSizeMultiplier={TITLE_BAND_MAX_FONT_SCALE}
                  >
                    {headed}
                  </Text>
                ) : null}
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: palette.card,
                      ...cardEdgeStyle(palette),
                    },
                  ]}
                >
                  {/* The title, and the one action on this card — issue #24.
                A reader wanted to send a dua to family. On the title line
                because it names what will be sent: a control at the foot
                of a card this tall is a long way from the thing it acts
                on, and further still once the Arabic has been read. */}
                  <View style={styles.titleRow}>
                    <Text
                      style={[styles.title, { color: palette.text }]}
                      maxFontSizeMultiplier={TITLE_BAND_MAX_FONT_SCALE}
                    >
                      {/* Per-dua localized title falls back to bundled English. */}
                      {heading ? titleUnder(headed, title, i18n.language) : title}
                    </Text>
                    <View style={styles.titleGap} />
                    {heard ? <DuaListenButton verse={heard} title={title} /> : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: kept }}
                      accessibilityLabel={t(kept ? 'duas.unsave' : 'duas.save', {
                        title,
                      })}
                      hitSlop={10}
                      onPress={() => onSave(dua, !kept)}
                      style={({ pressed }) => [styles.saveBtn, { opacity: pressed ? 0.6 : 1 }]}
                      testID={`dua-save-${dua.id}`}
                    >
                      <StarIcon size={18} filled={kept} color={kept ? palette.accentSolid : palette.muted} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('duas.shareDua', {
                        defaultValue: 'Share {{title}}',
                        title,
                      })}
                      hitSlop={10}
                      onPress={() => onShare(dua)}
                      style={({ pressed }) => [
                        styles.shareBtn,
                        { opacity: pressed ? 0.6 : 1 },
                      ]}
                    >
                      <ShareIcon size={18} color={palette.muted} />
                    </Pressable>
                  </View>
                  {heard ? <DuaListenNotice verse={heard} /> : null}
                  {dua.parts ? (
                    <>
                      {/* What the set is: an instruction, not a meaning —
                          the meaning is each surah's own, under it. */}
                      {showTranslation ? (
                        <Text
                          style={[
                            styles.partNote,
                            latin.style,
                            { color: palette.muted },
                          ]}
                        >
                          {latin.open}
                          {t(`duas.${dua.id}.translation`, {
                            defaultValue: dua.translation,
                          })}
                          {latin.close}
                        </Text>
                      ) : null}
                      <SegmentedControl
                        accessibilityLabel={title}
                        segments={dua.parts.map((part, i) => {
                          const surah = findSurah(part.surah);
                          const name = surah ? surahName(surah, i18n.language) : String(part.surah);
                          const done = tabsDone[i];
                          return {
                            key: String(i),
                            label: done ? `${name} ✓` : name,
                            accessibilityLabel: name,
                          };
                        })}
                        value={String(partIndex)}
                        onChange={k =>
                          setPartSel(prev => ({ ...prev, [dua.id]: Number(k) }))
                        }
                      />
                    </>
                  ) : null}
                  {/* How it is said, before it is said. */}
                  {note ? (
                    <Text style={[styles.partNote, sourceSide, { color: palette.muted }]}>{sourceShown(note)}</Text>
                  ) : null}
                  {part && body?.basmalah ? (
                    <Text
                      style={[styles.arabic, duaSize, styles.basmalah, { color: palette.text }]}
                      accessibilityLabel={body.basmalah}
                    >
                      {body.basmalah}
                    </Text>
                  ) : null}
                  <Text
                    style={[styles.arabic, duaSize, { color: palette.text, textAlign: arabicAlign }]}
                    accessibilityLabel={arabicShown}
                  >
                    {arabicShown}
                  </Text>
                  {/* The two aids, behind their own names.

                Pronunciation is a Latin transliteration for readers who
                cannot read the Arabic line; both are hidden outright for
                Arabic readers, who need neither. */}
                  {buttons && (aids.length > 0 || (entries.length > 0 && !hadithAll)) ? (
                    <View style={styles.aidRow}>
                      {[...aids, ...(entries.length > 0 && !hadithAll ? [HADITH_AID] : [])].map(aid => {
                        const isOpen = !!openParts[`${dua.id}|${aid.part}`];
                        return (
                          <Pressable
                            key={aid.part}
                            accessibilityRole="button"
                            accessibilityState={{ expanded: isOpen }}
                            onPress={() => togglePart(`${dua.id}|${aid.part}`)}
                            style={[styles.aidChip, { backgroundColor: palette.controlBg }]}
                            testID={`dua-${aid.part}-${dua.id}`}
                          >
                            <ChevronIcon to={isOpen ? 'down' : 'forward'} size={11} color={palette.accentSolid} />
                            <Text style={[styles.aidChipText, { color: palette.accentSolid }]}>{t(aid.label)}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                  {sayOpen ? (
                    <Text
                      style={[
                        styles.translit,
                        readingText.style(READING_BASE_UNLEADED),
                        latin.style,
                        { color: palette.muted },
                      ]}
                      accessibilityLabel={translitShown}
                    >
                      {latin.open}
                      {translitShown}
                      {latin.close}
                    </Text>
                  ) : null}
                  {verse && meanOpen ? (
                    <QuranMeaning
                      verse={verse}
                      english={dua.translation}
                      style={[styles.translation, readingText.style(READING_BASE), { color: palette.text }]}
                    />
                  ) : meanOpen ? (
                    <Text
                      style={[
                        styles.translation,
                        readingText.style(READING_BASE),
                        latin.style,
                        { color: palette.text },
                      ]}
                    >
                      {/* Per-dua localized translation falls back to bundled
                    English — which, today, is what every locale gets. To
                    add another, drop entries under
                    `duas.<id>.translation` in that locale's JSON AND
                    teach `latin` above that they exist. Hidden entirely
                    when the app language is Arabic. */}
                      {latin.open}
                      {part
                        ? body?.translation ?? ''
                        : t(`duas.${dua.id}.translation`, {
                            defaultValue: dua.translation,
                          })}
                      {latin.close}
                    </Text>
                  ) : null}
                  {!hadithOpen ? null : !hadithMissing ? (
                    <DuaHadith
                      ids={entries}
                      brief={hadithAll}
                      onOpen={navigation?.navigate ? id => navigation.navigate?.('HadithReader', { id }) : undefined}
                    />
                  ) : hadithAll ? null : (
                    <DuaHadithGate packs={hadithMissing} />
                  )}
                  {counted && !one ? counterOf(dua) : null}
                  <View style={styles.metaRow}>
                    {link ? (
                      <Pressable
                        accessibilityRole="link"
                        accessibilityLabel={t('duas.openSource', { source: dua.source })}
                        hitSlop={10}
                        onPress={() =>
                          link.kind === 'ayah'
                            ? navigation?.navigate?.('QuranSurah', {
                                surahNumber: link.verse.surah,
                                scrollToAyah: link.verse.from,
                              })
                            : navigation?.navigate?.('HadithReader', { id: link.id, cited: link.cited || undefined })
                        }
                        style={({ pressed }) => [styles.sourceLink, { opacity: pressed ? 0.6 : 1 }]}
                        testID={`dua-source-${dua.id}`}
                      >
                        <Text style={[styles.meta, styles.source, sourceSide, { color: palette.accentSolid }]}>
                          {sourceShown(from)}
                        </Text>
                        <ChevronIcon size={10} color={palette.accentSolid} />
                      </Pressable>
                    ) : (
                      <Text
                        style={[
                          styles.meta,
                          styles.source,
                          sourceSide,
                          { color: palette.muted },
                        ]}
                      >
                        {sourceShown(from)}
                      </Text>
                    )}
                    {grades ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded: !!openParts[`${dua.id}|grades`] }}
                        onPress={() => togglePart(`${dua.id}|grades`)}
                        hitSlop={10}
                        testID={`dua-grades-${dua.id}`}
                        style={styles.gradesLink}
                      >
                        <ChevronIcon to={openParts[`${dua.id}|grades`] ? 'down' : 'forward'} size={10} color={palette.muted} />
                        <Text style={[styles.meta, { color: palette.muted }]}>{t('duas.gradersDiffer')}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {grades && openParts[`${dua.id}|grades`] ? (
                    <Text style={[styles.meta, sourceSide, { color: palette.muted }]}>{sourceShown(grades)}</Text>
                  ) : null}
                </View>
                </Fragment>
                );
              });

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      {split.on ? <CenteredColumn style={[styles.categoryBarPinned, { paddingTop: pageTop }]}>{header}</CenteredColumn> : null}
      <View style={split.on ? [splitStyles.panes, { width: split.width }] : styles.listScroll}>
      {split.on ? (
        <ScrollView
          testID="duas-beside"
          style={{ width: split.first, flexGrow: 0 }}
          contentContainerStyle={[styles.stack, { paddingBottom: SPACING.xl + footInset }]}
          contentInsetAdjustmentBehavior="never"
          keyboardShouldPersistTaps="handled">
          {top}
          {sections}
        </ScrollView>
      ) : null}
      <View style={split.on ? { width: split.second } : styles.listScroll}>
      {/* Tabs are wrapped in a fixed-height row pinned just under the
          system header, so when the active category has only one or two
          duas the chips stay at the top instead of vertically centering
          (#101 follow-up). The dua list ScrollView fills the rest of
          the screen and starts at a predictable y-offset. */}
      {/*
        THE WAY OUT DOES NOT SCROLL AWAY — issue #45.

        This row used to be the first thing in the list, so on the morning
        adhkār — twenty-odd duas, each recited three or seven or a hundred
        times — the only exit was however far back up the reader had come.
        Someone half way through their adhkār should not have to leave the
        text to leave the screen.

        Out here it is a bar, not a row: pinned under the system header,
        drawn on the page's own colour so the cards pass beneath it rather
        than through it, and it carries the page's top padding that the
        list gave up when it stopped being the list's first child.
      */}
      {open !== null ? (
        <CenteredColumn
          style={[
            styles.categoryBarPinned,
            { paddingTop: split.on ? 0 : pageTop, backgroundColor: palette.bg },
          ]}
        >
          <View style={styles.categoryBar}>
            <View style={[styles.categoryBarSide, styles.categoryBarSideStart]}>
              {split.on ? null : (
                <TabBackButton
                  onPress={() => setSelected(null)}
                  label={t('duas.allCategories', 'All duas')}
                />
              )}
            </View>
            <Text
              style={[styles.categoryTitle, { color: palette.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={TITLE_BAND_MAX_FONT_SCALE}
            >
              {open === 'saved' ? t('duas.saved') : t(`duas.cat.${open}`)}
            </Text>
            {/* THE FAR SIDE OF THE BAR, WHICH WAS EMPTY.
                The size control used to sit under this title, at the top
                of the list — so on the morning adhkār, twenty-odd duas
                long, a reader who wanted the meaning a size larger had to
                scroll back up to the title to reach it. The same walk the
                back arrow was moved out here to save, for the same reason.
                It goes opposite the arrow because that side held nothing
                but a spacer keeping the title centred, and a control is a
                better use of the room than a gap.
                In Arabic too: it sizes the dua itself as well as the aids. */}
            <View style={[styles.categoryBarSide, styles.categoryBarSideEnd]}>
              <TextSizeStepper />
            </View>
          </View>
          {single ? (
            <View style={styles.oneBar} testID="duas-one">
              <Text
                style={[styles.meta, tabularNumeralStyle, { color: palette.muted }]}
                maxFontSizeMultiplier={TITLE_BAND_MAX_FONT_SCALE}
              >
                {t('hadith.position', { n: at + 1, total: shown?.length ?? 0 })}
              </Text>
              <View style={styles.oneTrack}>
                <ProgressTrack progress={(at + 1) / (shown?.length ?? 1)} />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('duas.asList')}
                onPress={() => updateSettings({ duaOneAtATime: false })}
                hitSlop={6}
                style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? palette.controlBg : 'transparent' }]}
                testID="duas-as-list"
              >
                <ListIcon size={20} color={palette.accentSolid} />
              </Pressable>
              {optionsButton}
            </View>
          ) : null}
          {parts && !sorting && !ended ? (
            <DuaPartsBar
              parts={parts.map(p => ({ id: p.id, label: t(`duas.part.${p.id}`) }))}
              current={single ? headings.get(single.id)?.id ?? partAt : partAt}
              rtl={rtl}
              onPick={goToPart}
            />
          ) : null}
        </CenteredColumn>
      ) : null}
      <ScrollView
        ref={scrollRef}
        {...tabBarScroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.listScroll}
        contentContainerStyle={[
          styles.list,
          {
            paddingTop: open !== null || split.on ? SPACING.md : pageTop,
            // With the bar away the list runs to the screen's foot, so it
            // pads the home-indicator inset itself.
            paddingBottom:
              // Over a foot of its own, the page ends where the foot begins.
              single || sorting
                ? SPACING.lg
                : selected !== null
                ? tabBarInset + insets.bottom
                : Math.max(tabBarInset, keyboard + SPACING.lg),
          },
        ]}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* The gap lives HERE, not on the ScrollView's content container.
            `contentContainerStyle`'s gap separates the ScrollView's DIRECT
            children, and since the column went in there has been exactly
            one of those — so it separated nothing and every dua sat flush
            against the next, one long slab of cards. The stack is the
            thing whose children need spacing, so the spacing belongs on
            the stack. Both props, because CenteredColumn is a plain
            pass-through on a phone and only grows its inner column on a
            tablet or a Mac. Same fix as LogScreen; see duaCardSpacing. */}
        <CenteredColumn innerStyle={styles.stack} style={styles.stack}>
          {split.on || selected !== null ? null : top}
          {shown?.length === 0 && (open !== null || asked.trim().length > 1) ? (
            <Text style={[styles.none, { color: palette.muted }]}>{t('duas.noResults')}</Text>
          ) : null}
          {open !== null && shown?.length && !one && !sorting ? (
            <View style={styles.startRow}>
              <View style={styles.start}>
                <Button
                  variant={RECITED.has(open) ? 'primary' : 'secondary'}
                  label={left > 0 ? t('duas.continueAt', { n: left + 1, total: shown.length }) : t('duas.oneAtATime')}
                  onPress={() => updateSettings({ duaOneAtATime: true })}
                />
              </View>
              {optionsButton}
            </View>
          ) : null}
          {open !== null && !sorting && !ended && hadithAll && hadithMissing && (!single || duaEntries(single.id).length > 0) ? <DuaHadithGate packs={hadithMissing} /> : null}
          {sorting && shown ? (
            <>
              {(parts ?? [{ id: undefined, duas: shown }]).map(p => (
                <DuaOrderList
                  key={p.id ?? 'all'}
                  heading={p.id && t(`duas.part.${p.id}`)}
                  items={p.duas.map(d => {
                    const title = t(`duas.${d.id}.title`, { defaultValue: d.titleEn });
                    return { id: d.id, title: p.id ? titleUnder(t(`duas.part.${p.id}`), title, i18n.language) : title };
                  })}
                  onMove={onMove}
                />
              ))}
              {order?.length ? (
                <Button
                  variant="tertiary"
                  label={t('duas.standardOrder')}
                  onPress={() => void updateHadithRecord(r => setDuaOrder(r, open, [], Date.now()))}
                />
              ) : null}
            </>
          ) : null}
          {ended && open !== null ? (
            <DuaFinished
              group={open}
              title={open === 'saved' ? t('duas.saved') : t(`duas.cat.${open}`)}
              recorded={RECITED.has(open)}
              onClose={split.on ? undefined : () => setSelected(null)}
              onAgain={() => setFinished(null)}
            />
          ) : null}
          {shown === null ? (
            sections
          ) : sorting || ended ? null : single ? (
            <Animated.View
              onLayout={swipe.onLayout}
              style={{ transform: [{ translateX: swipe.x }] }}
              {...swipe.handlers}
            >
              {cards}
            </Animated.View>
          ) : (
            cards
          )}
        </CenteredColumn>
      </ScrollView>
      {single || sorting ? (
        <CenteredColumn
          style={[
            styles.oneFoot,
            short && styles.oneFootShort,
            { borderTopColor: palette.border, backgroundColor: palette.bg, paddingBottom: (short ? SPACING.xs : SPACING.md) + footInset },
          ]}
          innerStyle={styles.stack}
        >
          {single ? (
          <DuaFoot
            counter={
              (single.repeat ?? 0) > 1
                ? {
                    count: counts[countKeyOf(single, partOf(single))] ?? 0,
                    target: single.repeat ?? 0,
                    onCount: onMain,
                    onReset: () => onResetCount(single, countKeyOf(single, partOf(single))),
                  }
                : null
            }
            ready={countedOut(single, counts)}
            short={short}
            first={at === 0}
            last={last}
            onBack={() => step(-1)}
            onNext={onMain}
            onSkip={onSkip}
          />
          ) : (
            <Button label={t('common.done')} onPress={() => setOrdering(null)} />
          )}
        </CenteredColumn>
      ) : null}
      </View>
      </View>
      {open !== null && !one ? (
        <BackToTopButton
          visible={backToTop.show}
          onPress={backToTop.onPress}
          bottom={insets.bottom + SPACING.lg}
        />
      ) : null}
      {open !== null ? (
        <DuaOptionsSheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title={open === 'saved' ? t('duas.saved') : t(`duas.cat.${open}`)}
          group={open}
          aids={showTranslit}
          onOrder={(shown?.length ?? 0) > 1 ? () => setOrdering(open) : undefined}
        />
      ) : null}
      <ShareDuaSheet
        visible={sharing !== null}
        duaTitle={
          sharing
            ? t(`duas.${sharing.id}.title`, { defaultValue: sharing.titleEn })
            : ''
        }
        onPick={parts => {
          if (sharing) void send(sharing, parts);
        }}
        onClose={() => setSharing(null)}
      />
    </View>
  );
}

const _DuasScreenMemo = memo(DuasScreen);
export { _DuasScreenMemo as DuasScreenMemo };

const styles = StyleSheet.create({
  root: { flex: 1 },
  section: { gap: SPACING.sm },
  sectionTitle: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
    paddingHorizontal: SPACING.xs,
  },
  categoryChevron: {
    fontSize: TYPE.title2.fontSize,
    lineHeight: 22,
    includeFontPadding: false,
    // The count sits next to it, not across the row from it: two things
    // pinned to opposite edges of a 56pt row is a row with a hole in it.
    marginStart: -4,
  },
  listScroll: { flex: 1 },
  tabs: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.sm,
    alignItems: 'center',
  },
  tab: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    minHeight: 40,
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: TYPE.callout.fontSize,
    fontWeight: '400',
    lineHeight: 18,
    includeFontPadding: false,
  },
  list: { padding: SPACING.lg, paddingTop: 0 },
  categoryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    // The arrow carries its own inset; pull the row back so the glyph
    // sits on the list's edge rather than a step inside it.
    marginStart: -SPACING.sm,
  },
  categoryTitle: {
    // Shrinks, but does not take the room: the two sides are what centre
    // it, and a long category name truncates rather than pushing either
    // of them off the bar.
    flexShrink: 1,
    fontSize: TYPE.title2.fontSize,
    fontWeight: '500',
    textAlign: 'center',
  },
  /**
   * The bar's two ends, which grow equally and never shrink.
   *
   * Equal growth is what centres the title on the PAGE rather than on
   * whatever is left beside the arrow — the job the fixed 28pt spacer
   * used to do back when the far side held nothing. It has to be a pair
   * of flexible ends now that one of them holds a control several times
   * the arrow's width. `flexShrink: 0` so neither end is squeezed into
   * its own contents by a long name; the title gives way first.
   */
  categoryBarSide: {
    flexGrow: 1,
    flexShrink: 0,
    flexBasis: 0,
    // The size control's own width, on both sides: a long name is drawn
    // smaller between them, where it used to run under the control.
    minWidth: 108,
    flexDirection: 'row',
    alignItems: 'center',
  },
  // A browser does not draw a long name smaller: there the arrow's side gives
  // up what the arrow does not use. Not on a phone, whose layout would put
  // every name off the middle for it.
  categoryBarSideStart: Platform.OS === 'web' ? { minWidth: 44 } : {},
  categoryBarSideEnd: { justifyContent: 'flex-end' },
  // The pinned bar's own frame: the list's horizontal padding, so the
  // arrow lands exactly where it did when it was the list's first row.
  categoryBarPinned: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  stack: { gap: SPACING.md },
  partTitle: { fontSize: TYPE.title3.fontSize, fontWeight: '500', paddingTop: SPACING.md, paddingHorizontal: SPACING.xs },
  oneBar: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginEnd: -SPACING.sm },
  // The track hangs a step under what is above it (a download's row): not here.
  oneTrack: { flex: 1, marginTop: -SPACING.sm, marginHorizontal: SPACING.sm },
  oneFoot: { gap: SPACING.md, paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, borderTopWidth: StyleSheet.hairlineWidth },
  oneFootShort: { paddingTop: SPACING.xs },
  startRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  start: { flex: 1 },
  iconButton: { width: 44, height: 44, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: RADIUS.lg, padding: SPACING.lg, gap: SPACING.sm },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    // The title takes the room; the control keeps its own.
    gap: SPACING.sm,
  },
  title: {
    flexShrink: 1,
    fontSize: TYPE.title3.fontSize,
    fontWeight: '400',
  },
  // Pushed to the trailing edge, and `marginStart: 'auto'` rather than a
  // Spacer so a long title shrinks past it instead of pushing it off the
  // card. Never `Left`/`Right` — this screen is read in Arabic and Urdu.
  titleGap: { flexGrow: 1 },
  saveBtn: { padding: 2 },
  shareBtn: { marginStart: SPACING.xs, padding: 2 },
  /**
   * The QURAN face, not the body one.
   *
   * A dua as this app prints it is fully vocalised — every harakah, the
   * quranic annotation marks, the small alif — and a good third of the
   * corpus is literal Quran (Ayat al-Kursi, the three quls). Amiri body
   * is a text face; AmiriQuran was cut for exactly this: taller
   * diacritics that stack without colliding, and mushaf letterforms.
   *
   * The leading was ALREADY the Quran face's (2.17x, per the note in
   * typography.ts), so the page had been paying the taller face's line
   * spacing while drawing with the shorter face — the worst of both, and
   * why it read as loose and slightly wrong.
   */
  arabic: {
    writingDirection: 'rtl',
    ...arabicTextStyle('quran'),
  },
  /** The two aid toggles, side by side under the Arabic. */
  aidRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: 2,
  },
  gradesLink: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  aidChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
  },
  aidChipText: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  translit: { fontSize: TYPE.callout.fontSize, fontStyle: 'italic' },
  translation: { fontSize: TYPE.callout.fontSize, lineHeight: 22 },
  partNote: { fontSize: TYPE.footnote.fontSize, lineHeight: 18 },
  // The basmalah opens the surah on a line of its own, centred.
  basmalah: { textAlign: 'center' },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  meta: { fontSize: TYPE.label.fontSize },
  source: { flexShrink: 1 },
  sourceLink: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: TYPE.body.fontSize, paddingVertical: SPACING.sm },
  searchInputRtl: { textAlign: 'right' },
  searchClear: { padding: SPACING.xs },
  none: { padding: SPACING.xl, textAlign: 'center', fontSize: TYPE.callout.fontSize },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
  counterBtn: {
    flex: 1,
    // "0 / 3" is read from the left in every language.
    direction: 'ltr',
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
  },
  counterValue: { fontSize: 28, fontWeight: '500' }, // tokens-ok-line: display or Arabic scale, sized by hand
  counterTarget: { fontSize: TYPE.body.fontSize, fontWeight: '400' },
  counterReset: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
  },
  counterResetLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
});

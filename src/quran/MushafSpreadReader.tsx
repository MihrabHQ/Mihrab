/**
 * Spread mushaf reader — large screens only: iPad, Mac Catalyst, large
 * foldables (docs/archive/mushaf-reader-split-plan.md, step 3).
 *
 * Each FlatList ITEM is a whole spread — pages paired RTL, odd page on the
 * right, even on the left, (1,2) forming the decorative opening spread
 * exactly as the printed Madinah mushaf does (see `spreadForPage` in
 * mushafSpread.ts). Because the pair IS the item, "skips a page" cannot be
 * expressed: the FlatList index is the spread index, and a `pagingEnabled`
 * snap lands on nothing else.
 *
 * No zoom concept: a spread is width-fit, height-capped, centred. The one
 * internal branch: a portrait window (iPad portrait) shows a single
 * centred page per item instead of a pair. A Catalyst window resize
 * re-derives everything from `useWindowDimensions` — and re-pairs —
 * without losing the current page.
 */
// tokens-ok: mushaf page surfaces per tone; not app chrome
import { ReciteFollowChip } from './recite/ayahsRecite';
import { WordReaderChip } from './wordStudy/WordReaderChip';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  FlatList,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { useWindowSize } from '../responsive/windowSize';
import { afterInteractions } from '../utils/afterInteractions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHeaderHeight } from '@react-navigation/elements';
import { useTranslation } from 'react-i18next';
import { useIsActive } from '../hooks/useIsActive';
import { finishKhatmahPortion } from './khatmahActions';
import { useVeilLift, VEIL_MAX_MS } from './fullscreenVeil';
import { useRotationFade } from './rotationFade';
import { useFootRoom } from './useFootRoom';
import MushafTextPageSurface from './MushafTextPageSurface';
import type { AyahRef } from './MushafTextPage';
import type { WordInk } from './ayahMarks';
import { spreadCount, spreadForPage } from './mushafSpread';
import {
  MushafJumpModal,
  MushafPageFooter,
  MushafPageHeader,
  useMushafReaderCore,
  type AyahMarkProps,
  type KhatmahFinish,
  type MushafReaderProps,
} from './mushafReaderCore';
import { RangePickBanner } from './audio/RangePickBanner';
import { AyahActionSheet } from './mushaf/AyahActionSheet';
import {
  MushafIndexSidebar,
  SIDEBAR_WIDTH,
  sidebarShown,
} from './MushafIndexSidebar';
import { MushafIndexOver } from './MushafIndexOver';
import { MushafPageScrubber } from './MushafPageScrubber';
import { PageBarPill, PageBarStrip } from './recite/pageBar';
import { PagePlayer, PagePlayerNotice } from './audio/PagePlayer';
import { ActiveWordProbe } from './audio/ActiveWordProbe';
import { useRegisterKeyPaging } from './useKeyPaging';
import { useMushafPager } from './useMushafPager';
import { useWebSwipePaging } from './useWebSwipePaging';
import { useMushafFontSet, warmAround } from './useMushafPageFont';
import { findPageForAyah } from './pages';
import { riwayahById, type RiwayahId } from './riwayat';
import { toneIsDark, type MushafTone } from './mushafTone';
import { useScrubberChrome } from './useScrubberChrome';
import { readingLock } from './useVolumeKeyPaging';
import { setQuranPrefs } from './quranState';
import { volumeKeysAvailable } from '../native/volumeKeys';
import {
  spreadColumn,
  spreadGeometry,
  spreadGeometryFits,
  spreadGeometryKey,
  spreadPageWidth,
  useSettledSpreadGeometry,
} from './spreadPageGeometry';
import { RADIUS } from '../theme/tokens';
import { LIST_LAID_OUT_LTR } from '../utils/listLayout';
import { ChevronIcon, CloseIcon } from '../theme/icons';

/**
 * Pages either side of the one being read whose fonts are registered
 * ahead. Three, not two: the pager steps by a spread, so the next item
 * starts two pages on and its far page is three.
 */
const WARM_RADIUS = 3;

/** One item while opening, three once the transition is over — see the
 *  same pair in MushafPhoneReader. */
const WINDOW_OPENING = 1;
const WINDOW_READING = 3;

type ColumnProps = {
  page: number;
  colW: number;
  chrome: 'both' | 'label' | 'pill' | 'none';
  /** Which half of a spread this is; 'single' when there is no pair. */
  side: 'left' | 'right' | 'single';
  /** The column's page size and margin, or null while the geometry does
   *  not yet belong to the list on screen — the chrome draws, the page
   *  waits. */
  fit: { pageW: number; pageH: number; margin: number; inner: number } | null;
  navPad: number;
  isFullscreen: boolean;
  tone: MushafTone;
  ornament: string;
  riwayah: RiwayahId;
  accent: string;
  marks: AyahMarkProps;
  /** Only ever set on the page they are on — see MushafPhoneReader. */
  selected: AyahRef | null;
  playing: AyahRef | null;
  /** Each word's own ink: the muṣḥaf from memory (recite/), on the pages it listens over. */
  wordInk: WordInk | null;
  finish: KhatmahFinish | null;
  onToggleFullscreen: () => void;
  onWordPress: (ref: AyahRef, page: number, word?: number) => void;
  onOpenJump: () => void;
  /** The reading lock (#75) — see MushafPhoneReader's PageItemProps. */
  locked: boolean;
  wordsLive: boolean;
  lock: { onUnlock: () => void; onHint: () => void; ground: string } | null;
};

/**
 * One page column: header chrome, page placed to its margin, footer.
 *
 * Memoised, and handed only what is its own, for the reasons set out at
 * the head of MushafPhoneReader: the reader re-renders for every recited
 * ayah and every turn, and a column whose props have not changed should
 * not notice.
 */
const SpreadColumn = React.memo(function SpreadColumn({
  page,
  colW,
  chrome,
  side,
  fit,
  navPad,
  isFullscreen,
  tone,
  ornament,
  riwayah,
  accent,
  marks,
  selected,
  playing,
  wordInk,
  finish,
  onToggleFullscreen,
  onWordPress,
  onOpenJump,
  locked,
  wordsLive,
  lock,
}: ColumnProps) {
  // The margins and the strip still toggle fullscreen on a locked page:
  // on an iPad they are the ONLY way in and out of fullscreen (no bar
  // button, no hold), and the toggle loses nothing — the page stays, and
  // the badge in the fullscreen band is the way to unlock once the
  // header has gone.
  const onTap = onToggleFullscreen;
  // Outer edge gets the full margin, the gutter side its half of the gutter
  // (spreadColumn).
  // rtl-safe: physical left/right on purpose. A muṣḥaf's spread is
  // physically ordered — page 1 is the rightmost sheet — and the list
  // itself is pinned `direction: 'ltr'` for the same reason (see
  // `listWrap`). Start/End here would mirror the gutter into the outer
  // margin in Arabic and Urdu.
  const margin = fit?.margin ?? 0;
  const inner = fit?.inner ?? 0;
  const pad =
    side === 'left'
      ? { paddingLeft: margin, paddingRight: inner } // rtl-safe: physical, like the pager itself — see above.
      : side === 'right'
        ? { paddingLeft: inner, paddingRight: margin } // rtl-safe: physical, like the pager itself — see above.
        : { paddingHorizontal: margin };
  return (
    <View style={[styles.column, { width: colW }]}>
      {/* The header strip toggles fullscreen too — with a tap on a word now
          opening the ayah, the strip and the margins are where the chrome
          is put away and brought back.

          `accessible={false}`, or the strip becomes ONE element to
          VoiceOver and swallows the tone pill inside it: a Pressable is
          accessible by default, and an accessible parent hides its
          children. Seen on the Mac — the pill's label read out, the press
          landed on the strip. */}
      <Pressable
        accessible={false}
        onPress={onTap}
        style={{ paddingTop: navPad }}>
        <MushafPageHeader
          page={page}
          isFullscreen={isFullscreen}
          tone={tone}
          ornament={ornament}
          riwayah={riwayah}
          show={chrome}
          // The badge on the page that carries the name (the label side),
          // in fullscreen only — out of it the sidebar's lock button is up.
          // The facing page ('none') takes it too, unseen, so both header
          // rows stand the badge's height and the pages stay level.
          lock={isFullscreen && chrome !== 'pill' ? lock : null}
        />
      </Pressable>
      <View style={[styles.pageBox, pad]}>
        {fit ? (
          <Pressable onPress={onTap}>
            <MushafTextPageSurface
              page={page}
              width={fit.pageW}
              height={fit.pageH}
              // One page upright or two facing, always whole: never scrolled.
              openingPlate
              riwayah={riwayah}
              tone={tone}
              accentColor={accent}
              {...marks}
              selected={selected}
              playing={playing}
              wordInk={wordInk}
              // A TAP ON A WORD OPENS ITS AYAH — tafsir, "play from here",
              // bookmark, share. It used to toggle fullscreen, on the
              // reasoning that reading is the common act and a panel the
              // rare one; in practice a tap on the words is what everyone
              // tries first when they want the ayah, and a long press is
              // what nobody guesses. Fullscreen moved to where the words are
              // not: the margins, the header strip, the ⛶ in the navigation
              // bar. A long press still opens the ayah, for hands that
              // learned it that way.
              //
              // The handler itself, not an arrow around it. An arrow is a
              // new function on every render of this list, and it reaches
              // all fifteen lines of every mounted page through three memos
              // — every one of which compared unequal and rebuilt ~250
              // pieces on each page turn and each recited ayah. The screen
              // learned this once (mushafRenderChurn.test) and the readers
              // reintroduced it one level down.
              onWordPress={wordsLive ? onWordPress : undefined}
              onWordLongPress={wordsLive ? onWordPress : undefined}
            />
          </Pressable>
        ) : null}
      </View>
      {/* Under its page, which stands nearer the gutter than the middle of its
          half: the same margins as the page's own. */}
      <View style={pad}>
        <MushafPageFooter
          page={page}
          ornament={ornament}
          onPress={locked ? () => undefined : onOpenJump}
          finish={
            finish
              ? {
                  day: finish.day,
                  when: finish.when,
                  // Not behind the lock (#113) — see MushafPhoneReader.
                  onPress: finishKhatmahPortion,
                }
              : null
          }
        />
      </View>
    </View>
  );
});

/** Memoised on its props — see the same note on MushafPhoneReader. */
export const MushafSpreadReader = React.memo(function MushafSpreadReader(
  props: MushafReaderProps,
) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — volumeKeysAvailable() (Dimensions.get)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { isFullscreen, onToggleFullscreen, veil, indexOpen, onIndexClose } = props;
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { width, height } = useWindowSize();
  const core = useMushafReaderCore(props);
  const {
    playback,
    riwayah,
    totalPages,
    tone,
    pageBg,
    ornament,
    currentPage,
    setCurrentPage,
  } = core;
  // Applied here, ahead of every `getPageLayout` this render makes: the
  // page column's height is measured in the set the pages are drawn in.
  const fontSet = useMushafFontSet(toneIsDark(tone));

  /**
   * Display cutout / rounded corners (v2.8.2). `insets.left`/`insets.right`
   * are PHYSICAL edges — they never flip with the UI language — and a spread
   * must stay centred, so the reader reserves the LARGER of the two on BOTH
   * sides: the pages only narrow, they never shift off centre
   * (docs/mushaf-fidelity-rules.md). The inset sits on the container, which
   * is painted `pageBg`, so the page colour still reaches the screen edge.
   */
  const sideInset = Math.max(insets.left, insets.right);
  /**
   * The index is what the extra width is FOR (design review 2d) — but only
   * when there is width to spare and the reader is not in fullscreen,
   * which means "the page, nothing else". Portrait collapses it away: an
   * iPad portrait cannot hold a spread and a sidebar at a readable size.
   */
  /**
   * ── MEASURED, BECAUSE THE WINDOW'S OWN SIZE IS NOT RELIABLE ─────────
   *
   * `useWindowDimensions` is the app's answer to "how big is the window",
   * and on Mac Catalyst it is wrong whenever the window is not where the
   * hook last looked: drag it to a second display and it goes on
   * reporting the first display's size indefinitely. A reader that sizes
   * its pages from that number lays a wide landscape window out as a
   * portrait one — which is the bug this replaced, and it looked like
   * three pages jammed into a two-page window with the leftmost running
   * under the sidebar and every column drawing its own chrome.
   *
   * So both boxes are taken from `onLayout`: `box` is the content row —
   * the sidebar included, because pairing is a question about the whole
   * window's shape — and `list` is the pager's own viewport, which is
   * exactly one item wide by definition and needs no model of what took
   * width out of it.
   *
   * The window is still the SEED, for the first frame only: `onLayout`
   * has not run when the list mounts, and `initialScrollIndex` needs an
   * item width that is not zero or the pager opens on page one. A frame
   * at the window's guess, then the truth.
   */
  const footRoom = useFootRoom({ isFullscreen, landscape: width > height, bare: 0 });
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [list, setList] = useState({ w: 0, h: 0 });
  const boxW = box.w || Math.max(0, width - sideInset * 2);
  const boxH = box.h || Math.max(0, height - sideInset * 2);
  const showSidebar = !isFullscreen && sidebarShown(boxW);
  /**
   * One pager item = the list viewport (v2.24.1). Measured rather than
   * derived: the sidebar is a SIBLING in the row and takes its width out
   * of the reader, and an item sized to anything wider overflows — the
   * list is `inverted`, so the overflow lands on the leading edge and the
   * left-hand page of every spread ran under the sidebar, clipped
   * mid-line (v2.8.5, fixed then by subtracting the sidebar, which was
   * the same model one term better).
   */
  const pageWidth = spreadPageWidth(
    list.w || Math.max(0, boxW - (showSidebar ? SIDEBAR_WIDTH : 0)),
  );

  // The one internal branch: portrait window → single centred page per
  // item; landscape → a facing pair per item.
  const paired = boxW > boxH;
  const itemCount = paired ? spreadCount(totalPages) : totalPages;

  const indexForPage = useCallback(
    (page: number) => (paired ? spreadForPage(page, totalPages).index : page - 1),
    [paired, totalPages],
  );
  // The spread's right-hand (odd) page is "current" — the first one read
  // in RTL (same convention as pageFromScroll).
  const pageForIndex = useCallback(
    (index: number) => (paired ? index * 2 + 1 : index + 1),
    [paired],
  );

  const listRef = useRef<FlatList<number>>(null);

  // The header floats over the page on BOTH platforms (MushafSurahScreen's
  // `headerTransparent`, Android since 2026-09-25), so both pad below it.
  // This was iOS-only after the Android header went transparent: on an
  // Android tablet in landscape the spread and the index sidebar started
  // under the bar, the surah frame and the search field cut off at the top.
  //
  // Coming out of fullscreen the header is some frames behind, and its height
  // is 0 until then: the height it had is the height it will have, and the
  // pages are laid out for it at once (as on the phone).
  const windowed = !isFullscreen;
  const [lastHeader, setLastHeader] = useState(0);
  if (headerHeight > 0 && headerHeight !== lastHeader) setLastHeader(headerHeight);
  const headerDue = windowed && headerHeight === 0 && lastHeader > 0;
  const navPad = windowed ? headerHeight || lastHeader : 0;

  // Every input that decides a page's size, folded into one value and
  // published once it has stopped moving — see spreadPageGeometry.ts.
  const live = spreadGeometry({
    listW: list.w,
    listH: list.h,
    boxW: box.w,
    boxH: box.h,
    navPad,
  });
  const geometry = useSettledSpreadGeometry(live);
  const geometrySig = spreadGeometryKey(geometry);
  /** A size is still on its way: neither cover comes off yet. */
  const settling = headerDue || spreadGeometryKey(live) !== geometrySig;
  // A settled geometry from before a rotation names the old width and the
  // old pairing; the new items must not lay their pages out against it.
  const availH = spreadGeometryFits(geometry, pageWidth, paired)
    ? geometry.availH
    : null;

  const data = useMemo(
    () => Array.from({ length: itemCount }, (_, i) => i),
    [itemCount],
  );

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: pageWidth,
      offset: pageWidth * index,
      index,
    }),
    [pageWidth],
  );

  /**
   * How the list moves and how a movement becomes a page — the settle,
   * the guard against settling our own scrolls, the arrows, the re-anchor
   * on resize. All of it lives in `useMushafPager`, where it runs without
   * a FlatList and is tested with fake offsets and fake timers; this
   * component only points it at the list and says what a turn means.
   */
  const { commitPageTurn } = core;
  const onTurn = useCallback(
    (page: number, prevPage: number) => {
      commitPageTurn(page, prevPage);
      setCurrentPage(page);
    },
    [commitPageTurn, setCurrentPage],
  );
  const { handlers: pagerHandlers, turnPage } = useMushafPager({
    list: listRef,
    itemCount,
    pageWidth,
    currentPage,
    indexForPage,
    pageForIndex,
    onTurn,
    // A drag beginning, an arrow, a chevron: recitation follow steps aside
    // for whatever the reader is about to do by hand.
    onTurnStart: core.suspendFollow,
    // Dragged and came back. Nothing was navigated to, so lift the
    // suspension armed at drag begin rather than leaving recitation
    // follow off for thirty seconds after a gesture that did nothing.
    onSettleNoop: core.resumeFollow,
  });

  // THIS is the reader Mac and iPad render in text mode — `MushafReader`
  // is the gate in front of it. The keyboard is bound once, up there;
  // this is how the pages it can see say where they are.
  useRegisterKeyPaging(props.keyTurn, turnPage);

  // The neighbours' fonts, registered ahead of the turn — from here, once
  // per turn, rather than as a per-page prop. A bundled riwayah has none.
  useEffect(() => {
    if (riwayahById(riwayah).render !== 'glyph') return;
    warmAround(currentPage, WARM_RADIUS, fontSet);
  }, [currentPage, riwayah, fontSet]);

  // One item while opening, three once the transition is out of the way.
  const [windowSize, setWindowSize] = useState(WINDOW_OPENING);
  useEffect(() => {
    const task = afterInteractions(() =>
      setWindowSize(WINDOW_READING),
    );
    return () => task.cancel();
  }, []);

  // Which page each of the per-page things is on, so every other page can
  // be handed null and stay put.
  const selectedPage =
    core.sheetVisible && core.selected ? core.selected.page : 0;
  const playingPage = useMemo(
    () =>
      core.recitingPage
        ? core.recitingPage
        : playback.active && playback.playing
          ? findPageForAyah(playback.active.surah, playback.active.ayah, riwayah)
          : 0,
    [core.recitingPage, playback.active, playback.playing, riwayah],
  );
  const finishPage = core.finish?.page ?? 0;

  const { marks, finish, selected, openSelection, openJump } = core;
  const railChrome = useScrubberChrome(tone);
  // The reading lock (#75), the same switch as the phone's.
  const lock = readingLock({
    lock: core.quran.prefs.touchLock,
    freeze: core.quran.prefs.touchLockFreeze,
    paging: core.quran.prefs.volumeKeyPaging,
    available: volumeKeysAvailable(),
  });
  const locked = lock.locked;
  // A tablet's browser turns by the finger, one spread a swipe — the same
  // as the phone reader (see the hook).
  const swipe = useWebSwipePaging({ turnPage, enabled: !locked });
  const wordsLive = lock.wordsLive;
  const setLock = useCallback((next: boolean) => setQuranPrefs({ touchLock: next }), []);
  const lockBadge = useMemo(
    () =>
      locked
        ? { onUnlock: () => setLock(false), onHint: () => undefined, ground: String(pageBg) }
        : null,
    [locked, setLock, pageBg],
  );
  // The page's accent — its frame, the beginning of a surah, the marks —
  // is the page bar's: the theme rendered for the PAGE's mode, not the
  // app's. On a night page under the Sky theme at a light hour the app's
  // accent is the midday's deep blue, which vanished on the black page
  // while the bar beside it wore the night's; the two now agree.
  const accent = railChrome.accent;
  /**
   * The recited ayah, as far as the PAGE is concerned — null while nobody
   * is looking.
   *
   * With the screen off the recitation keeps going, and every ayah used
   * to re-tint the page, re-run the follow-scroll and republish the word
   * for fifteen lines to consider, in a pocket. Handing the page nothing
   * while the app is away costs one re-render on the way out and one on
   * the way back, where the effects catch up to wherever the reciter has
   * got to. The player's bar keeps `playback.active` itself: it names the
   * ayah, and naming it is cheap.
   */
  const uiActive = useIsActive();
  // A recitation by ear is drawn and followed where one played aloud is.
  const playingRef = uiActive ? (core.recitingAt ?? playback.active) : null;
  /**
   * THE SPREAD ON SHOW FIRST, as on the phone (MushafPhoneReader). Full
   * screen and a turn lay every page out again, and three spreads are six:
   * the reader sat on an empty page until the four out of sight were drawn
   * too. They follow once the cover has gone, or at once for a finger.
   */
  const shape = `${paired ? 'side' : 'upright'}:${isFullscreen ? 'full' : 'bars'}`;
  const [drawnShape, setDrawnShape] = useState(shape);
  const allDrawn = drawnShape === shape;
  const drawAll = useCallback(() => setDrawnShape(shape), [shape]);
  useEffect(() => {
    if (allDrawn) return undefined;
    // The cover says when (`onUncovered`, and the veil below); this is only
    // there so that neither can leave the neighbours undrawn.
    const id = setTimeout(drawAll, VEIL_MAX_MS * 2);
    return () => clearTimeout(id);
  }, [allDrawn, drawAll]);
  const drawnAround = allDrawn ? null : indexForPage(currentPage);
  // The fullscreen veil: off once the pages are at the size they will keep.
  useVeilLift({ veil, ready: availH != null && !settling, layout: geometrySig, onLifted: drawAll });
  // A turn of the iPad: the platform covers the window at the turn, and
  // once the geometry fits again the pages fade back in — see
  // `rotationFade.ts`. (A Mac window being resized gets the React sheet.)
  const rotationFade = useRotationFade({
    covered: availH == null,
    settling,
    landscape: width > height,
    color: pageBg,
    active: uiActive,
    onUncovered: drawAll,
  });

  /** One page column, or an empty one for the blank half of a spread. */
  const renderColumn = useCallback(
    (
      page: number | null,
      colW: number,
      chrome: 'both' | 'label' | 'pill' | 'none',
      side: 'left' | 'right' | 'single' = 'single',
      draw = true,
    ) => {
      if (page == null || page < 1 || page > totalPages) {
        return <View style={{ width: colW }} />;
      }
      return (
        <SpreadColumn
          page={page}
          colW={colW}
          chrome={chrome}
          side={side}
          fit={draw && availH != null ? spreadColumn(availH, colW, side !== 'single') : null}
          navPad={navPad}
          isFullscreen={isFullscreen}
          tone={tone}
          ornament={ornament}
          riwayah={riwayah}
          accent={accent}
          marks={marks}
          selected={selectedPage === page ? selected : null}
          playing={playingPage === page ? playingRef : null}
          wordInk={core.wordInkPages.includes(page) ? core.wordInk : null}
          finish={finishPage === page ? finish : null}
          onToggleFullscreen={onToggleFullscreen}
          onWordPress={openSelection}
          onOpenJump={openJump}
          locked={locked}
          wordsLive={wordsLive}
          lock={lockBadge}
        />
      );
    },
    [
      core.wordInk,
      core.wordInkPages,
      locked,
      wordsLive,
      lockBadge,
      totalPages,
      availH,
      navPad,
      isFullscreen,
      tone,
      ornament,
      riwayah,
      accent,
      marks,
      selectedPage,
      selected,
      playingPage,
      playingRef,
      finishPage,
      finish,
      onToggleFullscreen,
      openSelection,
      openJump,
    ],
  );

  const renderItem = useCallback(
    ({ item: index }: { item: number }) => {
      const draw = drawnAround == null || index === drawnAround;
      if (!paired) {
        // Portrait: one centred page fills the item.
        return (
          <View style={[styles.item, { width: pageWidth, backgroundColor: pageBg }]}>
            {renderColumn(index + 1, pageWidth, 'label', 'single', draw)}
          </View>
        );
      }
      const spread = spreadForPage(index * 2 + 1, totalPages);
      // The item lays out physically LTR (the app drives RTL via text, not
      // I18nManager): even page on the left half, odd page on the right.
      // The label at the outer right. The outer left used to carry the
      // tone pill; the tone is the header's now (MushafToneHeaderButton),
      // so that corner keeps its row and draws nothing.
      return (
        <View
          style={[
            styles.item,
            styles.spreadRow,
            { width: pageWidth, backgroundColor: pageBg },
          ]}>
          {renderColumn(spread.left, pageWidth / 2, 'none', 'left', draw)}
          {renderColumn(spread.right, pageWidth / 2, 'label', 'right', draw)}
          {/* The gutter's own line. A printed muṣḥaf has a fold here and
              the eye uses it: without one, two pages of the same text at
              the same size read as a single wide column. Hairline and
              faint — a fold is not a rule. */}
          <View
            pointerEvents="none"
            style={[styles.gutter, { backgroundColor: ornament, opacity: 0.18 }]}
          />
        </View>
      );
    },
    [drawnAround, ornament, pageBg, pageWidth, paired, renderColumn, totalPages],
  );

  // Pointer environments (iPad trackpad, Catalyst, the Windows/Linux
  // build): wheel scroll doesn't drive a pagingEnabled list, so keep the
  // edge chevrons. The mushaf advances right-to-left: LEFT chevron = next,
  // right = previous.
  const showChevrons = Platform.OS === 'ios' || Platform.OS === 'web';
  const currentIndex = indexForPage(currentPage);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: pageBg,
          paddingTop: isFullscreen ? insets.top : 0,
          // Cutout on both sides (symmetric — see `sideInset`) and the
          // system navigation bar below. The container is the page colour,
          // so this clears the obstruction without opening a seam.
          paddingHorizontal: sideInset,
          paddingBottom: footRoom,
        },
      ]}>
      {/* The status bar's glyphs follow the PAGE, like the header's title:
          a night page under a light app theme wants light glyphs on its
          near-black ground, and the root's bar (which follows the theme)
          cannot know that. RN applies the most recently mounted StatusBar,
          and the root's is re-applied when this one unmounts. */}
      <StatusBar
        hidden={isFullscreen}
        barStyle={toneIsDark(tone) ? 'light-content' : 'dark-content'}
        animated
      />
      <View
        style={styles.body}
        // Raw: the geometry these feed is what settles, not them on their
        // own. Set only on a real change — `onLayout` fires on every
        // re-layout, and a setState with the same numbers on each one is a
        // render loop waiting for a reason.
        onLayout={e => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setBox(prev => (prev.w === w && prev.h === h ? prev : { w, h }));
        }}>
      {showSidebar ? (
        <MushafIndexSidebar
          currentPage={currentPage}
          riwayah={riwayah}
          onSelectPage={core.jumpToPage}
          // The navigation bar floats over the reader on iOS, and on Mac
          // Catalyst the window's traffic lights sit in the title-bar drag
          // region above it. The page columns already clear both with
          // `navPad`; without the same inset the sidebar's tab row started
          // underneath them — the Surah/Juz/Marks chips sat behind the
          // close/minimise/zoom buttons on Mac and behind the floating
          // back pill on iPad.
          topInset={Math.max(navPad, insets.top)}
        />
      ) : null}
      <View style={styles.reader}>
      <View
        style={[styles.listWrap, swipe?.areaStyle]}
        onLayout={e => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setList(prev => (prev.w === w && prev.h === h ? prev : { w, h }));
        }}
        // A finger down may be a swipe: the spread beside this one is drawn.
        // Always a handler: a view that gains or loses one is made or
        // unmade natively, and every page under it goes blank on the way.
        onTouchStart={drawAll}
        {...(swipe?.panHandlers ?? {})}>
        <Animated.View style={[styles.lean, swipe?.leanStyle]}>
        <FlatList
          ref={listRef}
          data={data}
          inverted
          horizontal
          {...LIST_LAID_OUT_LTR}
          // No scroll snapping under a finger in a browser — see the same
          // line in MushafPhoneReader: Safari re-snapped to the spread
          // being left mid-turn, and the turn never arrived.
          pagingEnabled={!swipe}
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={indexForPage(currentPage)}
          getItemLayout={getItemLayout}
          keyExtractor={i => (paired ? `s${i}` : `p${i}`)}
          renderItem={renderItem}
          onMomentumScrollEnd={pagerHandlers.onMomentumScrollEnd}
          onScroll={pagerHandlers.onScroll}
          scrollEventThrottle={16}
          onScrollToIndexFailed={pagerHandlers.onScrollToIndexFailed}
          onScrollBeginDrag={pagerHandlers.onScrollBeginDrag}
          // The reading lock (#75): no swipe turns the spread. The keys and
          // the chevrons still do — those are not a brush of the hand.
          scrollEnabled={!locked && !swipe}
          // The content has been laid out at a new width (a rotation, a
          // resize, another muṣḥaf): re-anchor the settled page against
          // it. The re-anchor that runs when the width CHANGES is executed
          // on Android before the list has that width, and is clamped to
          // the old one — see `guardExpired` in useMushafPager.
          onContentSizeChange={pagerHandlers.onContentSizeChange}
          windowSize={windowSize}
          maxToRenderPerBatch={2}
          initialNumToRender={1}
          removeClippedSubviews
          style={{ backgroundColor: pageBg }}
        />
        </Animated.View>
        {/* The rotation cover, as on the phone — see `phoneGeometryFits`.
            An iPad turned on its side re-pairs the list AND changes the
            item width, and the offset is corrected a frame later; without
            this the reader shows a spread mid-slide. */}
        {availH == null ? (
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: pageBg }]}
          />
        ) : null}
        {/* ...and its fade: already opaque when the cover goes, it lifts
            off the redrawn spread — see `rotationFade.ts`. */}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: pageBg, opacity: rotationFade },
          ]}
        />
        <PagePlayerNotice raised={!showSidebar} />
      </View>

      {showChevrons ? (
        <>
          {currentIndex < itemCount - 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('quran.nextPage', 'Next page')}
              hitSlop={8}
              onPress={() => turnPage(1)}
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.chevron,
                styles.chevronLeft,
                {
                  // Same ladder as the scrubber — page tone, or Verdant
                  // when the app theme matches the page's light/dark.
                  backgroundColor: railChrome.control,
                  opacity: hovered ? 0.95 : 0.4,
                },
              ]}>
              <ChevronIcon to="left" size={24} color={ornament} />
            </Pressable>
          ) : null}
          {currentIndex > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('quran.prevPage', 'Previous page')}
              hitSlop={8}
              onPress={() => turnPage(-1)}
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.chevron,
                styles.chevronRight,
                {
                  backgroundColor: railChrome.control,
                  opacity: hovered ? 0.95 : 0.4,
                },
              ]}>
              <ChevronIcon to="right" size={24} color={ornament} />
            </Pressable>
          ) : null}
        </>
      ) : null}

      {/* THE WAY OUT OF FULLSCREEN, IN A BROWSER. The app's iPad and Mac
          windows have the system's own way out (and Esc), and the strip
          and the margins toggle it there; a browser tab has none of that
          on screen, and a reader who came in by the ⛶ was left guessing.
          The ✕ sits at the outer corner of the left page, opposite the
          surah name — where the phone reader puts its own. */}
      {isFullscreen && Platform.OS === 'web' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('quran.exitFullscreen', 'Exit fullscreen')}
          hitSlop={12}
          onPress={onToggleFullscreen}
          style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
            styles.exitFullscreen,
            { backgroundColor: railChrome.control, opacity: hovered ? 1 : 0.75 },
          ]}>
          <CloseIcon size={16} color={ornament} />
        </Pressable>
      ) : null}

      {/* 604 pages is too many for ‹ ›. A rail states where you are and
          takes you anywhere in one drag. */}
      {showSidebar ? (
        <PageBarStrip chrome={railChrome} dark={toneIsDark(tone)}>
          <MushafPageScrubber
            page={currentPage}
            riwayah={riwayah}
            onSelectPage={core.jumpToPage}
            onPeekPage={core.peekPage}
            onOpenJump={core.openJump}
            chrome={railChrome}
            locked={locked}
          />
        </PageBarStrip>
      ) : (
        <PageBarPill chrome={railChrome} dark={toneIsDark(tone)} />
      )}
      </View>
      </View>

      {indexOpen && onIndexClose && !showSidebar && !isFullscreen ? (
        <MushafIndexOver
          currentPage={currentPage}
          riwayah={riwayah}
          topInset={Math.max(navPad, insets.top)}
          onSelectPage={core.jumpToPage}
          onClose={onIndexClose}
        />
      ) : null}

      {/* The fullscreen veil, over the sidebar and the rail too: they go with
          the chrome — see `fullscreenVeil.ts`. */}
      {veil ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: pageBg, opacity: veil.opacity },
          ]}
        />
      ) : null}

      {/* The word reader's chip: the held word's meaning, a tap from its card. */}
      <WordReaderChip riwayah={core.riwayah} hidden={core.sheetVisible} onOpen={core.openSelection} />

      {/* While a range's end is being picked on the page (rangePick.ts). */}
      <RangePickBanner />
      {/* The deferred selection: the mark on the page is drawn first. */}
      {core.sheetSelected ? (
        <AyahActionSheet
          visible={core.sheetShown}
          onClose={core.closeSheet}
          surah={core.sheetSelected.surah}
          ayah={core.sheetSelected.ayah}
          page={core.sheetSelected.page}
          word={core.sheetSelected.word}
          wordAsked={core.sheetSelected.wordAsked}
          scrollToAudio={core.sheetAudio}
        />
      ) : null}

      {/* The recitation's controls, drawn in the strip or the pill above. */}
      <PagePlayer page={currentPage} onPressPage={openJump} />
      {/* Publishes the recited word for the lines to follow — see the
          store for why it is a probe and not a prop. Mounted only while
          something plays: the hook behind it polls playback four times a
          second for as long as it is mounted, playing or not. */}
      {playback.active && playback.playing && uiActive ? (
        <ActiveWordProbe />
      ) : null}

      <MushafJumpModal
        visible={core.jumpVisible}
        onClose={core.closeJump}
        onJump={core.jumpToPage}
        totalPages={totalPages}
      />
      {/* The reciter is being followed on a page the hand has left (§4.5.3):
          the page is not pulled back; a tap goes there. Above the bar. */}
      {core.recitingPage > 0 &&
      (paired
        ? spreadForPage(core.recitingPage, totalPages).index !== spreadForPage(currentPage, totalPages).index
        : core.recitingPage !== currentPage) ? (
        <ReciteFollowChip
          label={t('recite.followingPage', { defaultValue: 'Following on page {{page}}', page: core.recitingPage })}
          onPress={() => {
            core.resumeFollow();
            core.jumpToPage(core.recitingPage);
          }}
          bottom={insets.bottom + 72}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  // Sidebar beside the reader; both fill the height.
  body: { flex: 1, flexDirection: 'row' },
  reader: { flex: 1 },
  /**
   * The pager is laid out LTR even when the app is (v2.8.4).
   *
   * `AppNavigationRoot` puts `direction: 'rtl'` on the whole tree for Arabic.
   * A horizontal ScrollView under RTL measures its content offset from the
   * RIGHT — so this list, whose `getItemLayout`, `initialScrollIndex` and
   * momentum-end index are all plain left-to-right multiples of the page
   * width, opened parked at x = contentSize (604 pages past the end). The
   * page, the juz label and the page medallion were all laid out correctly
   * and painted where nobody could see them: the mushaf was simply BLANK in
   * Arabic, and no amount of swiping brought it back.
   *
   * Right-to-left page turning is already handled — by `inverted`, which is
   * the mushaf's own reading order and has nothing to do with the UI
   * language. Two flips are one too many. The direction is pinned on the
   * pager only, so the ayah sheet and the mini player below still lay out
   * in the app's own direction.
   */
  listWrap: { flex: 1, direction: 'ltr' },
  lean: { flex: 1 },
  item: { height: '100%' },
  spreadRow: { flexDirection: 'row' },
  // Centred in the gap between the pages (spreadColumn).
  gutter: {
    position: 'absolute',
    top: '18%',
    bottom: '18%',
    left: '50%',
    width: StyleSheet.hairlineWidth,
  },
  column: { height: '100%' },
  pageBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // Physical left/right on purpose: the mushaf's page order is physical
  // (page 1 rightmost) regardless of UI locale direction.
  chevron: {
    position: 'absolute',
    top: '50%',
    marginTop: -24,
    width: 40,
    height: 48,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronLeft: { left: 8 },
  // Physical: the outer corner of the left page, like the chevrons.
  exitFullscreen: {
    position: 'absolute',
    top: 10,
    left: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitFullscreenGlyph: { fontSize: 17, lineHeight: 20 }, // tokens-ok-line: a glyph sized to its button
  chevronRight: { right: 8 },
  chevronGlyph: { fontSize: 30, fontWeight: '400', lineHeight: 34 }, // tokens-ok-line: display or Arabic scale, sized by hand
});

/**
 * Phone mushaf reader — both orientations, one component
 * (docs/archive/mushaf-reader-split-plan.md, step 2).
 *
 * Grown from `MushafPhoneLandscape`'s FlatList: portrait and landscape are
 * the SAME tree, so rotation never remounts — it only re-derives the page
 * geometry from `useWindowDimensions` (see `phonePageGeometry.ts`):
 *
 * - `pageWidth` = window width (both orientations)
 * - `textWidth` = portrait: width − padding · landscape:
 *   `min(width − padding, height × 1.6)` (the reading zoom — the short
 *   side IS the portrait page width)
 * - the page column scrolls vertically only when the page is taller than
 *   the window (portrait: never — the page is height-fitted so
 *   `lineHeight = available height / lineCount`; landscape: always).
 *
 * The FlatList keeps its index across rotation; `getItemLayout` recomputes
 * from the new width. No zoom clamps, no windowed strip, no image-cache
 * math — this component is only ever mounted on a phone screen (useDeviceClass,
 * answered once at module scope) in text mode.
 *
 * ── WHAT A PAGE IS ALLOWED TO RE-RENDER FOR ───────────────────────────
 *
 * The list re-renders for every reason the reader does — a turn, a recited
 * ayah, the chrome coming or going, the player appearing — and each of
 * those used to reach every mounted page: `renderItem` closed over the
 * whole core and the current page, so it was a new function every render,
 * and a page's props carried things that belonged to other pages (the
 * playing ayah, the selection) and so changed when THEY changed.
 *
 * A page is a memoised component now, and it is handed only what is its
 * own: the settled geometry, the marks, and the selection, the playing
 * ayah and the finish pill only when they are on it. Everything else on
 * the screen can re-render and the page does not notice.
 */
import { ReciteFollowChip } from './recite/ayahsRecite';
import { useReciteBarHeight } from './recite/barRoom';
import { WordReaderChip } from './wordStudy/WordReaderChip';
import React, {
  type ComponentRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Animated, FlatList, Platform, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from '../responsive/windowSize';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHeaderHeight } from '@react-navigation/elements';
import { useIsActive } from '../hooks/useIsActive';
import { useVeilLift, VEIL_MAX_MS } from './fullscreenVeil';
import { useRotationFade } from './rotationFade';
import {
  MushafJumpModal,
  MushafFullscreenButton,
  MushafLockButton,
  useMushafReaderCore,
  type MushafReaderProps,
} from './mushafReaderCore';
import { RangePickBanner } from './audio/RangePickBanner';
import { AyahActionSheet } from './mushaf/AyahActionSheet';
import { MushafPageScrubber } from './MushafPageScrubber';
import { MiniPlayer } from './audio/MiniPlayer';
import { ActiveWordProbe } from './audio/ActiveWordProbe';
import { readingLock, useVolumeKeyPaging } from './useVolumeKeyPaging';
import { setQuranPrefs } from './quranState';
import AsyncStorage from '../storage/appStorage';
import { volumeKeysAvailable } from '../native/volumeKeys';
import { useTranslation } from 'react-i18next';
import { useRegisterKeyPaging } from './useKeyPaging';
import { useWebSwipePaging } from './useWebSwipePaging';
import { useMushafPager } from './useMushafPager';
import { useMushafFontSet, warmAround } from './useMushafPageFont';
import { findPageForAyah } from './pages';
import { riwayahById } from './riwayat';
import { toneIsDark } from './mushafTone';
import { useScrubberChrome } from './useScrubberChrome';
import {
  FULLSCREEN_FOOTER_GAP,
  FULLSCREEN_HEADER,
  fullscreenFootRoom,
  PAGE_FOOTER_GAP,
  PAGE_TOP_GAP,
  phoneGeometryFits,
  geometryKey,
  VERTICAL_BAR_TITLE_H,
  phonePageGeometry,
  phonePageWidth,
  useSettledGeometry,
} from './phonePageGeometry';
import { SPACING } from '../theme/tokens';
import { landscapeTurnButtons, TURN_BUTTON_H } from './landscapeTurnButtons';
import {
  classifySideCutout,
  classifyTopCutout,
  useDisplayCutout,
  useRoundedCorners,
} from '../native/DisplayCutout';
import { useFootRoom } from './useFootRoom';
import { useVerticalBar } from '../native/VerticalBar';
import { LIST_LAID_OUT_LTR } from '../utils/listLayout';
import { PAGE_HEADER_PAD_TOP, PAGE_HEADER_CONTENT_H, PhonePageItem, styles } from './PhonePageItem';

/** Index per page: the FlatList index IS the page, less one. */
const pageIndex = (page: number) => page - 1;
const indexPage = (index: number) => index + 1;

/** Pages either side of the one being read whose fonts are registered ahead. */
const WARM_RADIUS = 2;


/** How long the "touch is locked" note stays after a touch. */
const LOCK_HINT_MS = 2200;
/** The first time the lock goes on, its note stays long enough to read. */
const LOCK_EXPLAIN_MS = 6000;
/** Written once the first-lock note has been shown (#75). */
export const LOCK_EXPLAINED_KEY = 'mihrab.quran.touchLockExplained.v1';

const WINDOW_OPENING = 1;
const WINDOW_READING = 5;
/** The pages that window keeps on each side of the one on show. */
const PAGES_EITHER_SIDE = 2;
/** After a turn: between the two beside it being drawn and the rest. */
const NEXT_PAGES_MS = 160;

/** How long after opening the neighbours are drawn. */
const WINDOW_OPEN_MS = 700;

/**
 * Memoised on its props. The gate in front of it re-renders on every
 * percent of a background font download and on every write to the Qur'an
 * state; the reader subscribes to what it needs itself, and the rest of
 * those renders were reaching the list for nothing.
 */
export const MushafPhoneReader = React.memo(function MushafPhoneReader(
  props: MushafReaderProps,
) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — volumeKeysAvailable() (Dimensions.get)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { isFullscreen, onToggleFullscreen, veil } = props;
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const vbar = useVerticalBar();
  const navHeaderHeight = useHeaderHeight();
  // Beside a vertical bar the native header is hidden and the screen draws
  // a one-line title instead (MushafSurahScreen), so that is what to clear.
  const headerHeight = vbar
    ? insets.top + VERTICAL_BAR_TITLE_H
    : navHeaderHeight;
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

  const listRef = useRef<FlatList<number>>(null);
  // Measured list viewport (excludes the fullscreen top inset padding).
  // Raw: the geometry it feeds is what settles, not this on its own.
  const [listH, setListH] = useState(0);
  // Where the pager starts, from the top of the window — the buttons in
  // the margins line up with a side camera measured in window terms.
  const listWrapRef = useRef<ComponentRef<typeof View>>(null);
  const [listTop, setListTop] = useState(0);

  /**
   * Display cutout / rounded corners (v2.8.2). `insets.left` and
   * `insets.right` are PHYSICAL edges — unlike padding they never flip with
   * the UI language — and the page must stay centred, so the reader reserves
   * the LARGER of the two on BOTH sides. The block only narrows; it never
   * shifts off centre, and no word moves line (docs/mushaf-fidelity-rules.md).
   *
   * The inset lives on the reader container, which is painted `pageBg`, so
   * the page colour still bleeds to the physical screen edge — an inset on
   * the navigator's theme-coloured content view is what left a strip of app
   * background beside the page.
   */
  /**
   * Beside an iPhone's vertical bar the page does NOT stay centred: it
   * runs from the far edge to the bar and scrolls, like the landscape
   * reading zoom. Reserving the bar on both sides left a strip of nothing
   * as wide as the bar on the other side, and fitted the page to the
   * height — small text in a tall, narrow box.
   */
  const padLeft = vbar
    ? vbar.side === 'left'
      ? Math.max(vbar.width, insets.left)
      : insets.left
    : Math.max(insets.left, insets.right);
  const padRight = vbar
    ? vbar.side === 'right'
      ? Math.max(vbar.width, insets.right)
      : insets.right
    : Math.max(insets.left, insets.right);
  const sideInset = (padLeft + padRight) / 2;
  /**
   * One pager item = the list viewport. Everything that pages by a frame —
   * `getItemLayout`, the momentum-end index, the page column — measures in
   * this, never the raw window width, or the snap drifts off the page.
   */
  const pageWidth = phonePageWidth(width, sideInset);
  // The nav header floats over the content on both platforms now (see
  // MushafSurahScreen's `headerTransparent`); keep the page chrome below
  // it out of fullscreen (0 in fullscreen, where there is no header).
  //
  // Coming back out of fullscreen the header is some frames behind: its
  // height is 0 until the platform has put it back, and a page laid out
  // against that was laid out again when it came. The height it had is the
  // height it will have.
  const landscape = width > height;
  const [uprightHeader, setUprightHeader] = useState(0);
  if (!landscape && headerHeight > 0 && headerHeight !== uprightHeader) setUprightHeader(headerHeight);
  const headerDue = !isFullscreen && headerHeight === 0;
  const chromePad =
    !isFullscreen ? headerHeight || (landscape ? 0 : uprightHeader) : 0;
  /**
   * FULLSCREEN PUTS THE PAGE HEADER BESIDE THE CUTOUT, NOT BELOW IT.
   *
   * The reader used to pad the whole window down by the top inset in
   * fullscreen, which on a Dynamic Island phone spends about 59pt of a
   * 874pt window on a strip of page colour with a black pill floating in
   * it — and then spends another 34 on the header row underneath. But the
   * row is a surah name at one end and a tone pill at the other, and the
   * island is in the MIDDLE: the two things never wanted the same points.
   *
   * So the row is drawn ACROSS the inset band, centred on the island, and
   * the page begins where the row ends. The label is capped at the near
   * half of the window so a long surah name cannot run under the cutout
   * (`pageHeaderTextIsland`). Zero where there is no inset to share —
   * Android with the status bar hidden, and every phone without a cutout.
   */
  const islandPad = isFullscreen
    ? Math.max(
        0,
        insets.top / 2 - PAGE_HEADER_CONTENT_H / 2 - PAGE_HEADER_PAD_TOP,
      )
    : 0;
  const corners = useRoundedCorners();
  const footRoom = useFootRoom({
    isFullscreen,
    landscape,
    // On its side the page scrolls under the corners.
    bare: landscape ? 0 : fullscreenFootRoom(Math.max(corners.bottomLeft, corners.bottomRight)),
  });

  // What sits above the page inside each item — and therefore what the
  // geometry has to take off the viewport.
  const navPad = chromePad + islandPad;

  /**
   * WHICH SIDE OF THE CAMERA THE SURAH NAME GOES.
   *
   * The row above assumes the camera is in the middle of the band and
   * gives the label the near half — which put the name straight under the
   * lens on the phones that have it in a corner. The cutout's own
   * rectangles say where it is (`DisplayCutout`, Android; iOS's island is
   * always centred and the insets already describe it). A camera on the
   * left puts the name on the right, and the other way round; a centred
   * one keeps the name at the start, capped where the lens begins. The
   * reader's pager is pinned LTR, so these sides are physical.
   */
  const cutout = useDisplayCutout();
  const label = useMemo<{ side: 'start' | 'end'; maxWidth?: number }>(() => {
    if (!isFullscreen) return { side: 'start' };
    const { side, rect } = classifyTopCutout(cutout, width);
    if (!rect || side === 'none') return { side: 'start' };
    // The label's own horizontal padding, plus a finger's breadth of air
    // before the lens.
    const air = SPACING.lg + SPACING.md;
    if (side === 'left') {
      return { side: 'end', maxWidth: Math.max(0, width - (rect.x + rect.width) - air) };
    }
    return { side: 'start', maxWidth: Math.max(0, rect.x - air) };
  }, [isFullscreen, cutout, width]);
  /**
   * AND WHICH SIDE OF THE CAMERA THE EXIT BUTTON GOES.
   *
   * The button takes the end of the band the name left free, so on a
   * phone with the lens in a corner it is the button, not the name, that
   * would sit under the camera. It moves inward by the lens's own width
   * plus the same air the name keeps — onto the inner side of the camera,
   * where a thumb can reach it and a finger can see it. A centred camera
   * is between the two and needs nothing; so does a phone without one.
   * The header's own edge padding is already spent, so this is the rest.
   */
  const exitInset = useMemo(() => {
    if (!isFullscreen) return 0;
    const { side, rect } = classifyTopCutout(cutout, width);
    if (!rect || side === 'centre' || side === 'none') return 0;
    const air = SPACING.md;
    // The name is at the end when the camera is on the left, so the
    // button is on the left: clear the lens's right edge.
    if (side === 'left') return Math.max(0, rect.x + rect.width + air - SPACING.lg);
    // Camera on the right, button on the right: clear its left edge.
    return Math.max(0, width - rect.x + air - SPACING.lg);
  }, [isFullscreen, cutout, width]);

  /**
   * TWO BARS DO NOT FIT ACROSS A PHONE'S SHORT SIDE.
   *
   * Landscape leaves the reader about 300dp of height, and the page rail
   * and the mini player are ~48 and ~50 of it — stacked under a page that
   * is already a reading zoom. Both were drawn, the column was squeezed
   * between them, and the player itself ran off the bottom of the window
   * with its title and its buttons cut in half.
   *
   * While something is playing the player is the one that matters: it is
   * the transport, it names the ayah, and the rail's job — getting to a
   * distant page — is not what anyone is doing mid-recitation. Portrait
   * has room for both and keeps both.
   */
  const railYieldsToPlayer = width > height && playback.active != null;
  /** The height of a listening bar drawn over the foot of this reader, or 0. */
  const reciteBarRoom = useReciteBarHeight();
  // Every input that decides a page's box, folded into one value and
  // published once it has stopped moving — see phonePageGeometry.ts for the
  // three layouts per rotation this replaces.
  const live = phonePageGeometry({
    width,
    height,
    sideInset,
    navPad,
    headerReserve: isFullscreen ? FULLSCREEN_HEADER : PAGE_TOP_GAP,
    footerGap: isFullscreen ? FULLSCREEN_FOOTER_GAP : PAGE_FOOTER_GAP,
    listH,
    fillWidth: vbar != null,
  });
  const settled = useSettledGeometry(live);
  /**
   * A settled geometry from before a rotation describes a viewport that is
   * no longer on screen — and the pager's offset is a multiple of ITS
   * width, so for the frames before `reanchor` lands the window shows two
   * pages sliding into one. The pages stop drawing, and the cover below
   * hides the pager entirely, until the two agree again.
   */
  const geometry = phoneGeometryFits(settled, pageWidth) ? settled : null;
  const geometrySig = geometryKey(geometry);
  /**
   * A size the page is drawn from is still on its way: the box it is laid
   * out for is not the box it has, or the header has yet to be put back.
   * Neither cover comes off a page that is about to change again.
   */
  const settling = headerDue || geometryKey(live) !== geometryKey(settled);

  const data = useMemo(
    () => Array.from({ length: totalPages }, (_, i) => i + 1),
    [totalPages],
  );

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: pageWidth,
      offset: pageWidth * index,
      index,
    }),
    [pageWidth],
  );

  // One page while opening, then the neighbours for good — see
  // WINDOW_READING for why they no longer come and go.
  const [windowSize, setWindowSize] = useState(WINDOW_OPENING);
  const widenWindow = useCallback(() => setWindowSize(WINDOW_READING), []);
  useEffect(() => {
    const t = setTimeout(widenWindow, WINDOW_OPEN_MS);
    return () => clearTimeout(t);
  }, [widenWindow]);

  /**
   * The same pager the spread reader drives, with an index per page. It
   * used to be a hand-rolled copy of the mechanics — a settled ref, two
   * effects, a momentum handler — with none of the guard against settling
   * its own scrolls and none of the tests. One pager, two layouts.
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
    itemCount: totalPages,
    pageWidth,
    currentPage,
    indexForPage: pageIndex,
    pageForIndex: indexPage,
    onTurn,
    onTurnStart: () => {
      // A drag has begun before the opening widened the window: widen now.
      widenWindow();
      core.suspendFollow();
    },
    onSettleNoop: () => {
      core.resumeFollow();
    },
  });

  /**
   * A phone with a hardware keyboard attached is rare but real, and this
   * reader is also what an iPhone-idiom window shows, so it publishes its
   * turn like the spread reader does. Where there is no keyboard the
   * native module is absent and the binding never fires.
   */
  useRegisterKeyPaging(props.keyTurn, turnPage);
  // The volume buttons, when the reader has asked for them (#68).
  useVolumeKeyPaging(
    core.quran.prefs.volumeKeyPaging,
    core.sheetVisible,
    core.jumpVisible,
    turnPage,
    core.quran.prefs.volumeKeyUpForward,
  );
  // The reading lock (#72, #75): the page ignores swipes and taps when
  // asked, on every platform; the words stay live unless frozen; and the
  // volume buttons, where they are on, still turn the locked page.
  const lock = readingLock({
    lock: core.quran.prefs.touchLock,
    freeze: core.quran.prefs.touchLockFreeze,
    paging: core.quran.prefs.volumeKeyPaging,
    available: volumeKeysAvailable(),
  });
  const locked = lock.locked;
  // A browser on a touch screen turns by the finger's drag, one page at a
  // time, instead of the list's own snapping scroll — see the hook.
  const swipe = useWebSwipePaging({ turnPage, enabled: !locked });
  const wordsLive = lock.wordsLive;
  const [lockHint, setLockHint] = useState<'touch' | 'explain' | null>(null);
  const lockHintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showLockHint = useCallback((kind: 'touch' | 'explain' = 'touch') => {
    if (lockHintTimer.current) clearTimeout(lockHintTimer.current);
    setLockHint(kind);
    lockHintTimer.current = setTimeout(
      () => setLockHint(null),
      kind === 'explain' ? LOCK_EXPLAIN_MS : LOCK_HINT_MS,
    );
  }, []);
  useEffect(
    () => () => {
      if (lockHintTimer.current) clearTimeout(lockHintTimer.current);
    },
    [],
  );
  // The first lock explains itself (#75): what the page no longer answers,
  // and that the words still do. Once per device; after that a touch on
  // the locked page gets the short note.
  useEffect(() => {
    if (!locked) return undefined;
    let live = true;
    AsyncStorage.getItem(LOCK_EXPLAINED_KEY)
      .then(seen => {
        if (!live || seen === '1') return;
        AsyncStorage.setItem(LOCK_EXPLAINED_KEY, '1').catch(() => undefined);
        showLockHint('explain');
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [locked, showLockHint]);
  const setLock = useCallback((next: boolean) => setQuranPrefs({ touchLock: next }), []);
  const lockBadge = useMemo(
    () =>
      locked
        ? {
            onUnlock: () => setLock(false),
            onHint: () => showLockHint('touch'),
            ground: String(pageBg),
          }
        : null,
    [locked, setLock, showLockHint, pageBg],
  );
  const lockHintText = (() => {
    const unlock = t('quran.touchLockUnlockHint', 'Hold the lock to unlock.');
    if (lockHint === 'explain') {
      return `${t(
        wordsLive ? 'quran.touchLockExplain' : 'quran.touchLockExplainFreeze',
        wordsLive
          ? 'The page is locked: it will not turn or scroll away under your hand, but a tap on a word still opens its āyah.'
          : 'The page is locked and answers nothing but a press and hold.',
      )} ${unlock}`;
    }
    return `${t(
      lock.buttonsTurn ? 'quran.touchLockedHintButtons' : 'quran.touchLockedHint',
      lock.buttonsTurn
        ? 'The page is locked: the volume buttons turn it.'
        : 'The page is locked.',
    )} ${unlock}`;
  })();

  // The neighbours' fonts, registered ahead of the swipe — from here, once
  // per turn, rather than as a per-page prop that changed on two pages
  // every turn and re-rendered both. A bundled riwayah has no page fonts.
  useEffect(() => {
    if (riwayahById(riwayah).render !== 'glyph') return;
    warmAround(currentPage, WARM_RADIUS, fontSet);
  }, [currentPage, riwayah, fontSet]);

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
  // The page's accent — its frame, the beginning of a surah, the marks —
  // is the page bar's: the theme rendered for the PAGE's mode, not the
  // app's. On a night page under the Sky theme at a light hour the app's
  // accent is the midday's deep blue, which vanished on the black page
  // while the bar beside it wore the night's; the two now agree.
  const accent = railChrome.accent;
  // The ‹ › in the margins of a phone on its side, in fullscreen — see
  // `landscapeTurnButtons`. Nothing in portrait (the page fills the width)
  // or out of fullscreen (the rail is there).
  const sideCamera = classifySideCutout(cutout, width, height);
  const turnButtons =
    isFullscreen && width > height && geometry
      ? landscapeTurnButtons({
          padLeft,
          padRight,
          pageWidth,
          textWidth: geometry.textWidth,
          cutoutLeft: sideCamera.side === 'left' ? sideCamera.depth : 0,
          cutoutRight: sideCamera.side === 'right' ? sideCamera.depth : 0,
        })
      : null;
  // A punch-hole camera on the edge: both buttons on its line, so lens and
  // buttons read as one row. Otherwise the pager's middle (the stylesheet).
  const turnTop =
    sideCamera.side !== 'none'
      ? { top: sideCamera.centreY - listTop - TURN_BUTTON_H / 2, marginTop: 0 }
      : null;
  /**
   * The recited ayah, as far as the PAGE is concerned — null while nobody
   * is looking.
   *
   * With the screen off the recitation keeps going, and every ayah used
   * to re-tint the page, re-run the follow-scroll and republish the word
   * for fifteen lines to consider, in a pocket. Handing the page nothing
   * while the app is away costs one re-render on the way out and one on
   * the way back, where the effects catch up to wherever the reciter has
   * got to. The MiniPlayer keeps `playback.active` itself: it names the
   * ayah, and naming it is cheap.
   */
  const uiActive = useIsActive();
  // A recitation by ear is drawn and followed where one played aloud is.
  const playingRef = uiActive ? (core.recitingAt ?? playback.active) : null;
  // A turn of the phone: the platform covers the window at the turn, and
  // once the geometry fits again the page fades back in rather than
  // cutting in — see `rotationFade.ts`.
  /**
   * AFTER A TURN, OR FULL SCREEN, THE PAGE ON SHOW FIRST. Every page the
   * pager keeps is laid out again at the new size, four of them out of sight, and putting one on
   * screen takes the main thread tens of milliseconds: all five landed in
   * the frames the cover was coming off in. So the page on show is drawn
   * alone, the two beside it once the cover has gone, and the rest after
   * them — or all at once for a finger, which is about to need one.
   */
  const shape = `${landscape ? 'side' : 'upright'}:${isFullscreen ? 'full' : 'bars'}`;
  const [drawn, setDrawn] = useState({ shape, reach: PAGES_EITHER_SIDE });
  const reach = drawn.shape === shape ? drawn.reach : 0;
  const drawTo = useCallback((to: number) => setDrawn({ shape, reach: to }), [shape]);
  const drawAll = useCallback(() => drawTo(PAGES_EITHER_SIDE), [drawTo]);
  useEffect(() => {
    if (reach >= PAGES_EITHER_SIDE) return undefined;
    // The first step is the cover's to say (`onUncovered`); this one is only
    // there so that neither can leave the neighbours undrawn.
    const id = setTimeout(drawAll, reach === 0 ? VEIL_MAX_MS * 2 : NEXT_PAGES_MS);
    return () => clearTimeout(id);
  }, [reach, drawAll]);
  const drawBeside = useCallback(() => drawTo(1), [drawTo]);
  // The fullscreen veil (see `fullscreenVeil.ts`): the new layout has
  // settled and its lines are painted, and the veil can go.
  useVeilLift({ veil, ready: geometry != null && !settling, layout: geometrySig, onLifted: drawBeside });
  const rotationFade = useRotationFade({
    covered: geometry == null,
    settling,
    landscape,
    color: pageBg,
    active: uiActive,
    onUncovered: drawBeside,
  });
  // Null once every page is drawn, so that a page turn does not make new
  // items of them all.
  const drawnAround = reach >= PAGES_EITHER_SIDE ? null : currentPage;
  const renderItem = useCallback(
    ({ item: page }: { item: number }) => (
      <PhonePageItem
        page={page}
        pageWidth={pageWidth}
        geometry={drawnAround == null || Math.abs(page - drawnAround) <= reach ? geometry : null}
        navPad={navPad}
        isFullscreen={isFullscreen}
        label={label}
        exitInset={exitInset}
        tone={tone}
        ornament={ornament}
        riwayah={riwayah}
        pageBg={pageBg}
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
        itemH={Platform.OS === 'web' && listH > 0 ? listH : undefined}
      />
    ),
    [
      core.wordInk,
      core.wordInkPages,
      listH,
      pageWidth,
      geometry,
      drawnAround,
      reach,
      navPad,
      isFullscreen,
      label,
      exitInset,
      tone,
      ornament,
      riwayah,
      pageBg,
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
      locked,
      wordsLive,
      lockBadge,
    ],
  );

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: pageBg,
          // NO TOP INSET, in fullscreen or out of it: out of fullscreen the
          // navigator's header holds that room, and in fullscreen the page
          // header row is drawn across the band either side of the cutout —
          // see `islandPad`.
          // Cutout on both sides (symmetric, or only the vertical bar's
          // side beside one — see `padLeft`/`padRight`) and the
          // system navigation bar below. The container is the page colour,
          // so this clears the obstruction without opening a seam.
          paddingLeft: padLeft, // rtl-safe: the vertical bar is on a physical side
          paddingRight: padRight, // rtl-safe: the vertical bar is on a physical side
          // Not beside a vertical bar: the column takes the bottom corner,
          // and the inset there left a band of nothing under the scrubber.
          paddingBottom: vbar ? 0 : footRoom,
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
        style={[styles.listWrap, swipe?.areaStyle]}
        // A finger on the pager before the opening has widened the window
        // means a turn is coming now: draw the neighbours at once.
        onTouchStart={() => {
          widenWindow();
          if (reach < PAGES_EITHER_SIDE) drawAll();
          // Locked: say why the page did not move, and how to get the
          // controls, rather than look broken.
          if (locked) showLockHint();
        }}
        ref={listWrapRef}
        onLayout={e => {
          setListH(e.nativeEvent.layout.height);
          listWrapRef.current?.measureInWindow((_x: number, y: number) => setListTop(y));
        }}
        {...(swipe?.panHandlers ?? {})}>
        <Animated.View style={[styles.lean, swipe?.leanStyle]}>
        <FlatList
          ref={listRef}
          data={data}
          inverted
          horizontal
          {...LIST_LAID_OUT_LTR}
          // Not under a finger in a browser: the list never scrolls by
          // touch there, so CSS scroll snapping has nothing to snap — and
          // Safari re-snapped to the page being left while the turn's
          // smooth scroll was on its way, so the counter moved and the
          // page did not (iPhone, Safari and Chrome, 2026-11-04).
          pagingEnabled={!swipe}
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={currentPage - 1}
          getItemLayout={getItemLayout}
          keyExtractor={p => String(p)}
          renderItem={renderItem}
          onMomentumScrollEnd={pagerHandlers.onMomentumScrollEnd}
          onScroll={pagerHandlers.onScroll}
          scrollEventThrottle={16}
          onScrollToIndexFailed={pagerHandlers.onScrollToIndexFailed}
          onScrollBeginDrag={pagerHandlers.onScrollBeginDrag}
          // Touch-locked: only the volume buttons turn the page (#72). In a
          // touch browser the finger's drag turns it instead (`swipe`).
          scrollEnabled={!locked && !swipe}
          // The content has been laid out at a new width (a rotation, a
          // resize, another muṣḥaf): re-anchor the settled page against
          // it. The re-anchor that runs when the width CHANGES is executed
          // on Android before the list has that width, and is clamped to
          // the old one — see `guardExpired` in useMushafPager.
          onContentSizeChange={pagerHandlers.onContentSizeChange}
          // Two pages either side, drawn ahead and kept — see
          // WINDOW_READING.
          windowSize={windowSize}
          maxToRenderPerBatch={2}
          initialNumToRender={1}
          // Not clipped: a neighbour detached from the window had to be
          // put back as the drag pulled it in, which is the moment the
          // turn can least afford anything extra (#72).
          removeClippedSubviews={false}
          style={{ backgroundColor: pageBg }}
        />
        </Animated.View>
        {/* The rotation cover — see `phoneGeometryFits`. A plain sheet of
            the page colour over the pager while its offset and its item
            width disagree, so the reader never shows two pages sliding
            into one. `pointerEvents="none"`: it is not a modal, and a
            swipe that starts under it should still turn the page. */}
        {geometry ? null : (
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: pageBg }]}
          />
        )}
        {/* ...and its fade: already opaque when the cover goes, it lifts
            off the redrawn page — see `rotationFade.ts`. */}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: pageBg, opacity: rotationFade },
          ]}
        />
        {/* ON ITS SIDE, IN FULLSCREEN: THE ‹ › THE DESKTOP HAS. Drawn over
            the pager, not inside a page, so they stay where they are while
            the column scrolls — each centred between the display's edge
            and the text (see `landscapeTurnButtons`). The mushaf turns
            right to left: the left button is the next page. Like the
            spread's, they are not behind the reading lock — a press is
            not a brush of the hand. */}
        {turnButtons ? (
          <>
            {turnButtons.left != null && currentPage < totalPages ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('quran.nextPage', 'Next page')}
                hitSlop={8}
                onPress={() => turnPage(1)}
                style={({ pressed }) => [
                  styles.turnButton,
                  turnTop,
                  {
                    left: turnButtons.left, // rtl-safe: the mushaf's page order is physical
                    backgroundColor: railChrome.control,
                    opacity: pressed ? 0.95 : 0.5,
                  },
                ]}>
                <Text style={[styles.turnGlyph, { color: ornament }]}>‹</Text>
              </Pressable>
            ) : null}
            {turnButtons.right != null && currentPage > 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('quran.prevPage', 'Previous page')}
                hitSlop={8}
                onPress={() => turnPage(-1)}
                style={({ pressed }) => [
                  styles.turnButton,
                  turnTop,
                  {
                    right: turnButtons.right, // rtl-safe: the mushaf's page order is physical
                    backgroundColor: railChrome.control,
                    opacity: pressed ? 0.95 : 0.5,
                  },
                ]}>
                <Text style={[styles.turnGlyph, { color: ornament }]}>›</Text>
              </Pressable>
            ) : null}
          </>
        ) : null}
      </View>

      {/* The rail was iPad/Mac-only (design review 2d) on the theory that a
          phone has the swipe. But swiping is a page at a time: getting from
          juz 1 to juz 20 is three hundred swipes, and the reader who wants
          Yaseen has no way to ask for it. The rail costs 32pt and answers
          both.

          IT GOES IN FULLSCREEN (2026-09-25, at Hassan's request). It had
          stayed, on the argument that it is how you move through the
          muṣḥaf and the only thing that names the page — but fullscreen
          is asked for to see the page and nothing else, and the rail is
          ~48dp of chrome under a page that is stretched to fill the
          height anyway. What it did that mattered is kept: the page
          number is in the header row beside the ✕, and a tap on it opens
          the jump sheet, so a distant page is still two taps away.

          Landscape with the player up is the other exception: there the
          window is short, the player is the thing being used, and getting
          to a distant page is not what anyone is doing mid-recitation. */}
      {/* A LISTENING BAR TAKES THE SLIDER'S PLACE (recite/barRoom.ts). The
          bar is drawn by the screen, over this reader; this is its room,
          in fullscreen too, so the page ends above it — in landscape the
          bar lay over the last lines of a page that could not be scrolled
          clear of it. The container's own bottom inset is already under it. */}
      {reciteBarRoom > 0 ? (
        <View style={{ height: Math.max(0, reciteBarRoom - (vbar ? 0 : footRoom)) }} />
      ) : null}
      {!railYieldsToPlayer && !isFullscreen && reciteBarRoom === 0 ? (
        <MushafPageScrubber
          // Its views were seen kept at the other orientation's place —
          // the rail across the middle of a portrait page, the ⛶ off the
          // edge — after a turn and back. A turn gives it new ones.
          key={`${width}x${height}`}
          page={currentPage}
          riwayah={riwayah}
          onSelectPage={core.jumpToPage}
          onPeekPage={core.peekPage}
          onOpenJump={core.openJump}
          showJuz
          today={
            core.todayQuota
              ? {
                  done: core.todayQuota.doneToday,
                  total: core.todayQuota.today,
                }
              : null
          }
          chrome={railChrome}
          locked={locked}
          onLockedTouch={() => showLockHint('touch')}
          trailing={
            <View style={styles.barButtons}>
              {/* Only when asked for in Settings (or with the volume
                  buttons on), and always on a locked page: the way out. */}
              {core.quran.prefs.lockButton || locked ? (
                <MushafLockButton
                  color={railChrome.accent}
                  backgroundColor={railChrome.control}
                  locked={locked}
                  onLock={() => setLock(true)}
                  onUnlock={() => setLock(false)}
                  onHint={() => showLockHint('touch')}
                />
              ) : null}
              <MushafFullscreenButton
                color={railChrome.accent}
                backgroundColor={railChrome.control}
                onPress={onToggleFullscreen}
              />
            </View>
          }
        />
      ) : null}

      {/* Touch-locked and touched (#72): why the page did not move, and
          the way to the controls. Never in the way of a touch itself. */}
      {locked && lockHint ? (
        <View pointerEvents="none" style={styles.lockHintWrap}>
          <View
            style={[
              styles.lockHint,
              { backgroundColor: toneIsDark(tone) ? '#F2F2F2' : '#1F1F1F' }, // tokens-ok-line: a toast on either page tone
            ]}>
            <Text
              style={[
                styles.lockHintText,
                { color: toneIsDark(tone) ? '#1F1F1F' : '#F2F2F2' }, // tokens-ok-line: the toast's own ink
              ]}>
              {lockHintText}
            </Text>
          </View>
        </View>
      ) : null}

      {/* The fullscreen veil — see `fullscreenVeil.ts`. Last, and over the
          whole reader: the rail below the pager goes with the chrome, and a
          veil inside the pager left it uncovered — one frame of its control
          flashing as it was removed (seen in a 30fps recording). */}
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

      {/* The player takes the page number over from the page — see the
          footer in PhonePageItem for why it is worth the trade. */}
      <MiniPlayer page={currentPage} onPressPage={openJump} />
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
      {core.recitingPage > 0 && core.recitingPage !== currentPage ? (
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


/**
 * Phone mushaf reader — both orientations, one component
 * (docs/mushaf-reader-split-plan.md, step 2).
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
import {
  Animated,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useWindowSize } from '../responsive/windowSize';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHeaderHeight } from '@react-navigation/elements';
import { useIsActive } from '../hooks/useIsActive';
import { finishKhatmahPortion } from './khatmahActions';
import { useVeilLift, VEIL_MAX_MS } from './fullscreenVeil';
import { useRotationFade } from './rotationFade';
import MushafTextPageSurface, {
  mushafPageColumnHeight,
  portraitPageScrolls,
} from './MushafTextPageSurface';
import type { AyahRef } from './MushafTextPage';
import type { WordInk } from './ayahMarks';
import {
  MushafJumpModal,
  MushafPageFooter,
  MushafPageHeader,
  MushafFullscreenButton,
  MushafLockButton,
  useMushafReaderCore,
  type AyahMarkProps,
  type KhatmahFinish,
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
import {
  activeWordLineIndex,
  ayahLineBox,
  mushafLineHeight,
  phoneFollowOffset,
} from './mushafFollowScroll';
import { useActiveWordSelect } from './audio/activeWordStore';
import { riwayahById, type RiwayahId } from './riwayat';
import { toneIsDark, type MushafTone } from './mushafTone';
import { useScrubberChrome } from './useScrubberChrome';
import {
  FULLSCREEN_FOOTER_GAP,
  FULLSCREEN_HEADER,
  fullscreenFootRoom,
  PAGE_FOOTER_GAP,
  FOOTER_RESERVE,
  PAGE_TOP_GAP,
  phoneGeometryFits,
  geometryKey,
  VERTICAL_BAR_TITLE_H,
  phonePageGeometry,
  phonePageWidth,
  useSettledGeometry,
  type PhonePageGeometry,
} from './phonePageGeometry';
import { RADIUS, SPACING } from '../theme/tokens';
import {
  landscapeTurnButtons,
  TURN_BUTTON_H,
  TURN_BUTTON_W,
} from './landscapeTurnButtons';
import {
  classifySideCutout,
  classifyTopCutout,
  useDisplayCutout,
  useRoundedCorners,
} from '../native/DisplayCutout';
import { useFootRoom } from './useFootRoom';
import { useVerticalBar } from '../native/VerticalBar';
import { LIST_LAID_OUT_LTR } from '../utils/listLayout';

/** Index per page: the FlatList index IS the page, less one. */
const pageIndex = (page: number) => page - 1;
const indexPage = (index: number) => index + 1;

/** Pages either side of the one being read whose fonts are registered ahead. */
const WARM_RADIUS = 2;



/**
 * The page header row, as `MushafPageHeader` builds it: 10pt above a row of
 * ~21pt. Only the fullscreen island offset needs these, and only to put the
 * row's middle where the cutout's middle is.
 */
const PAGE_HEADER_PAD_TOP = 10;
const PAGE_HEADER_CONTENT_H = 21;

/**
 * The list's render window: ONE page while the reader opens, then two
 * either side of it, kept.
 *
 * ── WHY IT ONCE HELD ONE PAGE AT REST, AND WHY IT NO LONGER NEEDS TO ──
 *
 * The window used to drop back to the page being read whenever the pager
 * had been still for a few seconds, and widen to three again when a finger
 * landed. The reason was rotation: the platform resizes the pager before
 * any of our code runs, and the frame it composed under its rotation fade
 * showed the current page and its waiting neighbour side by side. With no
 * neighbour mounted there was nothing to reveal.
 *
 * Since then the window is covered at the turn itself, natively — Android
 * raises the cover in `onConfigurationChanged`, before the window draws at
 * the new size, and iOS in `viewWillTransition` (RotationCover, and see
 * `rotationFade.ts`) — so that frame is never on screen whatever is
 * mounted behind it.
 *
 * And the price of the narrow window was paid on every page turn that
 * came after a pause, which is most of them in recitation (#72): the touch
 * that started the swipe was also what began drawing the two neighbours —
 * a typeface each and ~150 lines of text — on the same thread the drag
 * needed. The first page of every turn stuttered. So now the neighbours,
 * two each side, are drawn once the opening is over and stay drawn: the
 * page the finger pulls in is already there, and so is the one after it
 * for a reader turning quickly.
 *
 * The opening still draws only the page being opened — its font and
 * fifteen lines should not share the push transition with four more.
 */
/** How long a press must be held on a touch-locked page to toggle the chrome. */
const LOCKED_HOLD_MS = 600;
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

type PageItemProps = {
  /**
   * The browser only: the item's height, the list's own. A native list
   * gives its cells the list's height, so `height: '100%'` is the list; a
   * browser's cell wrapper has no height of its own, and the item grew to
   * its content — taller than the window, with the page's last line under
   * the page bar and nothing to scroll it into view.
   */
  itemH?: number;
  page: number;
  /** Live: the FlatList item has to be exactly one viewport wide. */
  pageWidth: number;
  /** Settled: what the text is laid out against. Null before the first
   *  measurement, and the page draws nothing in its box. */
  geometry: PhonePageGeometry | null;
  /** Live: keeps the page chrome below iOS's floating header. */
  navPad: number;
  isFullscreen: boolean;
  /** Fullscreen: where the surah name goes so it is not under the camera. */
  label: { side: 'start' | 'end'; maxWidth?: number };
  /** Fullscreen: how far the exit button keeps in from its edge — the
   *  camera's width and some air when the lens is in its corner. */
  exitInset: number;
  tone: MushafTone;
  ornament: string;
  riwayah: RiwayahId;
  pageBg: string;
  accent: string;
  marks: AyahMarkProps;
  /** Only ever set on the page they are on — null on every other page,
   *  which is what lets those pages ignore a recited ayah or a selection
   *  happening somewhere else. */
  selected: AyahRef | null;
  playing: AyahRef | null;
  /** Each word's own ink: the muṣḥaf from memory (recite/), on the pages it listens over. */
  wordInk: WordInk | null;
  finish: KhatmahFinish | null;
  onToggleFullscreen: () => void;
  onWordPress: (ref: AyahRef, page: number, word?: number) => void;
  onOpenJump: () => void;
  /**
   * The reading lock (#72, #75): the page ignores swipes and taps — a grip
   * on the phone brushes it. A press and hold shows or hides the controls,
   * which the page always answers; a tap on a word still opens its āyah
   * unless `wordsLive` is off (the freeze).
   */
  locked: boolean;
  wordsLive: boolean;
  /** The badge in the fullscreen band, while locked (#75). */
  lock: { onUnlock: () => void; onHint: () => void; ground: string } | null;
};

const PhonePageItem = React.memo(function PhonePageItem({
  page,
  pageWidth,
  geometry,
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
  itemH,
}: PageItemProps) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — portraitPageScrolls() (glyphSet); mushafPageColumnHeight() (glyphSet)
  // (tools/compiler-impure.js; babel.reactCompiler.js has why that matters).
  'use no memo';
  // Locked: no tap does anything; a deliberate hold toggles the chrome.
  const onTap = locked ? undefined : onToggleFullscreen;
  const onHold = locked ? onToggleFullscreen : undefined;
  // Portrait: the page spans the width and is height-fitted — the surface
  // fills the box it is given, so the whole page is on screen with nothing
  // to scroll. Landscape: a READING zoom (1.6× the portrait width), so the
  // page is taller than the window and its column scrolls vertically.
  /**
   * The one page that still has a footer pays for it here, not in the
   * shared geometry.
   *
   * `phonePageGeometry` reserves the same small gap under every page now
   * that the medallion is gone. A khatmah portion ends on exactly one
   * page, and that page carries the "finish" pill — so it takes the
   * difference out of its own column. Reserving it globally would shorten
   * six hundred and three pages for a button on one of them, and letting
   * it overflow would make that page scroll in portrait, where a page is
   * supposed to be a page.
   */
  const columnViewportH = geometry
    ? geometry.viewportH -
      (finish
        ? FOOTER_RESERVE - (isFullscreen ? FULLSCREEN_FOOTER_GAP : PAGE_FOOTER_GAP)
        : 0)
    : 0;
  /**
   * Does this page's column scroll? Always on its side (the reading zoom);
   * upright, only when the screen is too short for the page at its
   * readable size — rather than squeezing its lines until they collide
   * or are cut, it keeps them and scrolls. See `portraitPageScrolls`.
   */
  const scrolls = geometry
    ? geometry.scrolling ||
      portraitPageScrolls({
        page,
        riwayah,
        textWidth: geometry.textWidth,
        viewportHeight: columnViewportH,
      })
    : false;
  const pageBoxH = geometry
    ? mushafPageColumnHeight({
        page,
        riwayah,
        textWidth: geometry.textWidth,
        viewportHeight: columnViewportH,
        scrolling: scrolls,
      })
    : 0;

  /**
   * The scrolling column follows the recitation — see `mushafFollowScroll`
   * for why the unit is the line and not the word. A portrait page that
   * fits has nothing to follow; one too tall for the screen scrolls and
   * follows like landscape (`scrolls`). A page that is not the one being
   * recited is handed `playing: null` and never runs this.
   */
  const columnRef = useRef<ScrollViewInstance>(null);
  const playingSurah = playing?.surah ?? 0;
  const playingAyah = playing?.ayah ?? 0;
  /* The line carrying the recited word, -1 when the reciter has no word
     timing (or the word is on another page). It wakes this item only when
     the recitation crosses to a new line, not on every word. */
  const wordLine = useActiveWordSelect(word =>
    playingAyah ? activeWordLineIndex(page, word) : -1,
  );
  /* Word-highlighted: the recited line goes to the TOP of the window, so
     an āyah running past the fold never leaves lines half cut. Keyed on
     the line alone — the āyah prop moves a tick before the word does, and
     reacting to it here is what sent the page back to the start of an
     āyah before on to the next. */
  useEffect(() => {
    if (!geometry || !scrolls || wordLine < 0) return;
    const lineHeight = mushafLineHeight(page, geometry.textWidth);
    if (lineHeight == null) return;
    // A frame later: a new geometry re-creates the column (its key), and a
    // scroll sent in that same commit reached the column being torn down —
    // on a foldable, every fold mid-recitation.
    const frame = requestAnimationFrame(() =>
      columnRef.current?.scrollTo({
        y: phoneFollowOffset(
          { y: wordLine * lineHeight, lineHeight },
          geometry.viewportH,
          pageBoxH,
        ),
        animated: true,
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [page, geometry, scrolls, pageBoxH, wordLine]);

  /* No word timing: follow the āyah's first line. Deferred, and dropped
     the moment a word arrives, so a word-timed reciter never sees it. */
  useEffect(() => {
    if (!geometry || !scrolls || !playingAyah || wordLine >= 0) return;
    const box = ayahLineBox(page, geometry.textWidth, playingSurah, playingAyah);
    if (!box) return;
    const t = setTimeout(() => {
      columnRef.current?.scrollTo({
        y: phoneFollowOffset(box, geometry.viewportH, pageBoxH),
        animated: true,
      });
    }, 700);
    return () => clearTimeout(t);
  }, [page, geometry, scrolls, playingSurah, playingAyah, pageBoxH, wordLine]);

  return (
    <View
      style={[
        styles.item,
        { width: pageWidth, backgroundColor: pageBg },
        itemH ? { height: itemH } : null,
      ]}>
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
        onLongPress={onHold}
        delayLongPress={LOCKED_HOLD_MS}
        style={{ paddingTop: navPad }}>
        {/* THE ROW IS FULLSCREEN-ONLY NOW (redesign plan §4). Out of
            fullscreen it was a juz label and a tone pill on a strip above
            the page, under a header that already names the surah: both
            moved into the page bar with the rail, and the page took the
            room. In fullscreen the row stays, as the surah name drawn
            across the status band — the only thing left that says where
            you are once the header is hidden. The pill does not come
            back with it: the bar keeps the tone button in both modes. */}
        {isFullscreen ? (
          <MushafPageHeader
            page={page}
            isFullscreen
            tone={tone}
            ornament={ornament}
            riwayah={riwayah}
            show="label"
            labelSide={label.side}
            labelMaxWidth={label.maxWidth}
            // THE WAY OUT, ACROSS FROM THE NAME. The strip and the margins
            // toggle fullscreen on a tap, but nothing on screen said so —
            // a reader who tapped in by the ⛶ was left to guess how to
            // get back. The button sits at the other end of the band from
            // the surah name, and on a phone whose camera is in that
            // corner it steps inward past the lens (`exitInset`).
            onExitFullscreen={onToggleFullscreen}
            exitInset={exitInset}
            // The rail is hidden in fullscreen now, so this is where the
            // page is named — and the tap that used to open the jump
            // sheet from the rail's readout opens it from here.
            onPageNumberPress={onOpenJump}
            lock={lock}
            // The phone is the one with a cutout in the middle of the
            // band. Where its position is known the cap above is exact;
            // where it is not, `island` asks for the centred one's share.
            island
          />
        ) : (
          <View style={styles.pageTopGap} />
        )}
      </Pressable>
      {geometry ? (
        <ScrollView
          /**
           * A FRESH COLUMN FOR EVERY LAYOUT. Fullscreen in and out,
           * rotation, the player coming and going: each is a new box for
           * the page, and on Android a change of box under a page being
           * recited — its lines re-rendering several times a second for
           * the highlight — could leave some lines' views drawn where the
           * previous layout had them: lines over the band, two lines in the
           * wrong order, until the page was turned. The layout's own key
           * gives each box its own views, laid out once, at that box.
           */
          key={`${geometryKey(geometry)}:${isFullscreen ? 'f' : 'w'}:${scrolls ? 's' : 'p'}`}
          ref={columnRef}
          style={styles.column}
          contentContainerStyle={
            scrolls ? styles.columnContent : undefined
          }
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled>
          <Pressable
            onPress={onTap}
            onLongPress={onHold}
            delayLongPress={LOCKED_HOLD_MS}
            style={[styles.pageWrap, { width: pageWidth }]}>
            <MushafTextPageSurface
              page={page}
              width={geometry.textWidth}
              height={pageBoxH}
              // Out of fullscreen only: that is where the blank above and
              // below the page was. Fullscreen keeps the fit it had.
              tight={!scrolls && !isFullscreen}
              openingPlate={!scrolls}
              riwayah={riwayah}
              tone={tone}
              accentColor={accent}
              {...marks}
              selected={selected}
              playing={playing}
              wordInk={wordInk}
              // A TAP ON A WORD OPENS ITS AYAH; the margins, the header
              // strip and the ⛶ in the navigation bar are where fullscreen
              // lives — see the same line in MushafSpreadReader for why
              // this changed, and for why it is the handler itself and not
              // an arrow around it.
              onWordPress={wordsLive ? onWordPress : undefined}
              onWordLongPress={wordsLive ? onWordPress : undefined}
            />
          </Pressable>
          {/* THE MEDALLION IS GONE FROM THE PHONE.

              It was a page number in a nicer frame, at the bottom of
              every page, on a screen that already says the page twice:
              the scrubber's readout carries it always, and the player
              carries it while it is up — pinned, as it happens, over
              exactly where the medallion sat. Giving the room back to
              the text is worth more than the ornament.

              What is left is the page a khatmah portion ends on. That
              footer carries the "mark it done" button, which is not
              decoration and has nowhere else to go: a text page is one
              shaped paragraph per line, so nothing can sit inline with
              it and anything floated over it covers the words it points
              at. It comes without the medallion. */}
          {finish ? (
            <MushafPageFooter
              page={page}
              ornament={ornament}
              onPress={locked ? () => undefined : onOpenJump}
              showPageNumber={false}
              finish={{
                day: finish.day,
                when: finish.when,
                // Not behind the lock (#113): a reader turning pages with
                // the volume buttons reaches the end of the day's portion
                // still locked, and this is the one thing to do there.
                // The lock is against a hand that brushes the page, and a
                // brush does not land on a pill at the foot of the last
                // page of the portion.
                onPress: finishKhatmahPortion,
              }}
            />
          ) : null}
        </ScrollView>
      ) : null}
    </View>
  );
});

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
  // (tools/compiler-impure.js; babel.reactCompiler.js has why that matters).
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
  const headerDue = !isFullscreen && !props.chromeCleared && headerHeight === 0;
  const chromePad =
    !isFullscreen && !props.chromeCleared ? headerHeight || (landscape ? 0 : uprightHeader) : 0;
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

const styles = StyleSheet.create({
  container: { flex: 1 },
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
  lockHintWrap: {
    position: 'absolute',
    start: SPACING.lg,
    end: SPACING.lg,
    bottom: '22%',
    alignItems: 'center',
  },
  lockHint: {
    borderRadius: 18,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    opacity: 0.92,
  },
  lockHintText: { fontSize: 14, textAlign: 'center' }, // tokens-ok-line: toast caption
  barButtons: { flexDirection: 'row', gap: SPACING.xs },
  item: { height: '100%' },
  column: { flex: 1 },
  /**
   * A scrolling column only. The fitted portrait column is exactly the viewport,
   * and padding it pushed the medallion off the bottom of a page that had
   * nothing to scroll.
   */
  columnContent: { paddingBottom: SPACING.xl },
  pageWrap: { alignItems: 'center' },
  pageTopGap: { height: PAGE_TOP_GAP },
  // Physical sides on purpose, as on the spread: the page order is.
  turnButton: {
    position: 'absolute',
    top: '50%',
    marginTop: -TURN_BUTTON_H / 2,
    width: TURN_BUTTON_W,
    height: TURN_BUTTON_H,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  turnGlyph: { fontSize: 30, fontWeight: '400', lineHeight: 34 }, // tokens-ok-line: the spread's chevron glyph
});

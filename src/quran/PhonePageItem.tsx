/**
 * One page of the phone's muṣḥaf, as its list draws it.
 */
import React, { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { PageBarPillRoom, usePillRoom } from './recite/pageBar';
import { finishKhatmahPortion } from './khatmahActions';
import MushafTextPageSurface, { mushafPageColumnHeight, portraitPageScrolls } from './MushafTextPageSurface';
import type { AyahRef } from './MushafTextPage';
import type { WordInk } from './ayahMarks';
import { MushafPageFooter, MushafPageHeader, type AyahMarkProps, type KhatmahFinish } from './mushafReaderCore';
import { activeWordLineIndex, ayahLineBox, mushafLineHeight, phoneFollowOffset } from './mushafFollowScroll';
import { useActiveWordSelect } from './audio/activeWordStore';
import { type RiwayahId } from './riwayat';
import { type MushafTone } from './mushafTone';
import {
  FULLSCREEN_FOOTER_GAP,
  PAGE_FOOTER_GAP,
  FOOTER_RESERVE,
  PAGE_TOP_GAP,
  geometryKey,
  type PhonePageGeometry,
} from './phonePageGeometry';
import { RADIUS, SPACING } from '../theme/tokens';
import { TURN_BUTTON_H, TURN_BUTTON_W } from './landscapeTurnButtons';

/**
 * The page header row, as `MushafPageHeader` builds it: 10pt above a row of
 * ~21pt. Only the fullscreen island offset needs these, and only to put the
 * row's middle where the cutout's middle is.
 */
export const PAGE_HEADER_PAD_TOP = 10;

export const PAGE_HEADER_CONTENT_H = 21;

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
  /** The player's bar stands in the margin, and covers none of the page. */
  railFits: boolean;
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

export const PhonePageItem = React.memo(function PhonePageItem({
  page,
  pageWidth,
  geometry,
  navPad,
  isFullscreen,
  railFits,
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
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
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
  // Kept clear of the pill, which lies over the foot of the page in full screen.
  const pillRoom = usePillRoom(isFullscreen, railFits);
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
          geometry.viewportH - pillRoom,
          pageBoxH,
        ),
        animated: true,
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [page, geometry, scrolls, pageBoxH, pillRoom, wordLine]);

  /* No word timing: follow the āyah's first line. Deferred, and dropped
     the moment a word arrives, so a word-timed reciter never sees it. */
  useEffect(() => {
    if (!geometry || !scrolls || !playingAyah || wordLine >= 0) return;
    const box = ayahLineBox(page, geometry.textWidth, playingSurah, playingAyah);
    if (!box) return;
    const t = setTimeout(() => {
      columnRef.current?.scrollTo({
        y: phoneFollowOffset(box, geometry.viewportH - pillRoom, pageBoxH),
        animated: true,
      });
    }, 700);
    return () => clearTimeout(t);
  }, [page, geometry, scrolls, playingSurah, playingAyah, pageBoxH, pillRoom, wordLine]);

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
          {isFullscreen ? <PageBarPillRoom page={page} fits={!scrolls} railFits={railFits} scrollTo={y => columnRef.current?.scrollTo({ y, animated: true })} /> : null}
        </ScrollView>
      ) : null}
    </View>
  );
});

export const styles = StyleSheet.create({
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

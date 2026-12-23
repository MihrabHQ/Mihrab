/**
 * The phone page's geometry — as one value, published once per change.
 *
 * ── WHAT A ROTATION USED TO COST ──────────────────────────────────────
 *
 * A mushaf page is fifteen justified lines in a page-specific font, ~260
 * drawn pieces, laid out by the platform's text engine. It is worth laying
 * out exactly once per size, and the phone reader was laying it out three
 * times per rotation and twice per fullscreen toggle — for every mounted
 * page, so nine and six layouts of Arabic text on a phone that was also
 * trying to animate the rotation.
 *
 * The cause was that the page's box was assembled from inputs that arrive
 * on different frames and were each fed straight through:
 *
 *   1. `useWindowDimensions` swaps width and height at once. The page was
 *      laid out at the new width against the OLD list height, which the
 *      list had not re-measured yet.
 *   2. On a notched phone the safe-area insets change a render later —
 *      landscape puts the notch on a side — so `pageWidth` changed again,
 *      and the page was laid out again.
 *   3. The list's own `onLayout` then arrived with the real height, and
 *      `useSettledMeasure` published it a hundred milliseconds after it
 *      stopped moving: the layout that was actually wanted, third.
 *
 * Fullscreen on iOS was the same shape: the floating header's height came
 * out of the box immediately, then the list re-measured, then the page
 * was laid out again.
 *
 * ── THE RULE ──────────────────────────────────────────────────────────
 *
 * Every input that decides the page's box is folded into ONE geometry
 * here, and that one value is what settles — so a burst of inputs, however
 * many frames it takes, publishes one geometry when it is over. Until
 * then the page keeps the geometry it has: an old page briefly stretched
 * under the rotation animation, which the platform is cross-fading anyway,
 * rather than three fresh ones nobody sees.
 *
 * And a page is never laid out against a GUESSED viewport. Before the
 * list has been measured there is no geometry, and the reader draws
 * nothing in the box; the first page waits on its font for longer than
 * that anyway.
 */
import { useEffect, useState } from 'react';
import { cornerInsetAt } from '../native/DisplayCutout';

/**
 * Breathing room either side of the page inside its column.
 *
 * The page keeps its own margin inside this — `MUSHAF_PAGE_INSET_EM` of
 * its font, which is where the ink that overshoots a line's ends lands —
 * so this is only what separates that margin from the edge of the
 * screen. It was 10dp when the inset was a share of the width and the
 * two together, with the box slack, cost the text an eighth of the
 * screen; the spread reader has kept 4dp all along.
 */
export const H_PADDING = 4;

/**
 * How much bigger the landscape text is than portrait. The landscape
 * screen's short side IS the portrait page width, so this is a direct
 * multiple of it.
 */
export const LANDSCAPE_ZOOM = 1.6;

/**
 * Estimated header-row height, dp — the chrome above the page, in
 * FULLSCREEN, where the row carries the surah name across the status band.
 *
 * Out of fullscreen the row is gone (redesign plan §4, "the immersive
 * reader"): the juz label and the tone control moved down into the page
 * bar with the rail, the surah name is the navigation header's title, and
 * the 34dp the row cost went back to the text. What remains above the page
 * is `PAGE_TOP_GAP`, so the first line does not sit against the header.
 */
export const HEADER_RESERVE = 34;
/**
 * What sits above the page out of fullscreen. The page's own reserve for
 * the marks above its first line (`fitLinesWithInk`) is already a breath;
 * this only keeps the header's edge off the ink. It was 8, and with the
 * reserve and the first line's leading on top of it the text started a
 * finger's width below the header — the blank was the complaint.
 */
export const PAGE_TOP_GAP = 2;

/**
 * What a footer costs when one IS drawn.
 *
 * On the phone that is now only the khatmah "finish this portion" pill,
 * on the one page a portion ends on — see `PhonePageItem`, which takes
 * the difference out of that page's own column rather than out of the
 * shared geometry. The spread reader keeps its own copy of this: it has
 * a medallion on every page and always did.
 */
export const FOOTER_RESERVE = 42;

/**
 * What stays below the last line on an ordinary page.
 *
 * The page number used to live down here in a medallion, and the reader
 * has two better ones — the scrubber's readout says the page, and the
 * player says it while it is up. Two or three page numbers on one screen
 * is not redundancy that helps.
 *
 * The room does not all go back to the text, though: reclaiming the whole
 * 42dp put the last ayah hard against the top edge of the player card,
 * and the band of nothing became no band at all, which reads as the text
 * running UNDER the card. A page wants to end, not stop.
 *
 * The default; the phone's reader passes its own two, `PAGE_FOOTER_GAP` and
 * `FULLSCREEN_FOOTER_GAP`.
 */
export const FOOTER_GAP = 14;

/**
 * What stays below the last line out of fullscreen. Smaller than
 * fullscreen's: there the page places its last line's ink a hair above
 * the page bar itself (`fitLinesWithInk`'s tight fit), so the band of
 * nothing was this AND that, and the two together read as wasted.
 * Fullscreen keeps its own fit and gap — nothing there was asked to move.
 */
export const PAGE_FOOTER_GAP = 8;

/**
 * Fullscreen's own two. Its strip holds the way out, a 30dp button between
 * the row's paddings: 50dp, not the 34 of a row of text. It was reserved as
 * 34 with `FOOTER_GAP` under it, 48 in all, so every page in fullscreen ran
 * 2dp past its column — nothing on an ordinary page, whose foot is blank, and
 * the bottom rule of the frame on an opening plate.
 */
export const FULLSCREEN_HEADER = 50;
export const FULLSCREEN_FOOTER_GAP = 4;

/** A gesture phone's strip: the most a page gives up for the corners. */
const FOOT_ROOM_MAX = 24;
/** What a page upright keeps clear of its sides, at the least. */
const PAGE_SIDE_ROOM = 4;

/**
 * The room under a page in full screen where nothing of the system's is left
 * at the foot (a phone's navigation buttons, put away): what the display's
 * rounded corners would take off the ends of the last line, and off the frame
 * of the two opening pages. None on a square display. Pure.
 *
 * A corner is as deep at a distance from the side as it is wide at that
 * distance from the foot, so the one is asked for the other.
 */
export function fullscreenFootRoom(cornerRadius: number): number {
  const curve = cornerInsetAt(cornerRadius, PAGE_SIDE_ROOM);
  return Math.min(FOOT_ROOM_MAX, Math.max(0, Math.ceil(curve) - FULLSCREEN_FOOTER_GAP));
}

/**
 * The title row above the page beside an iPhone's vertical bar. The
 * header's controls moved into the bar's column, so what is left at the
 * top is the surah name — one line, not a navigation bar.
 */
export const VERTICAL_BAR_TITLE_H = 30;

/** How long the inputs have to stay still before a geometry is published. */
export const GEOMETRY_QUIET_MS = 100;

export type PhonePageGeometry = {
  /**
   * The pager item's width this geometry was computed FOR.
   *
   * Not used to lay anything out — it is how the reader tells a settled
   * geometry that belongs to the list on screen from one left over from
   * before a rotation. See `phoneGeometryFits`, and the same field on the
   * spread's geometry, which needed it first.
   */
  pageWidth: number;
  /** Width of the page's text block, dp. */
  textWidth: number;
  /** The pager viewport less the page's own chrome, dp. */
  viewportH: number;
  /** Landscape: the column scrolls a reading zoom. Portrait: height-fitted. */
  scrolling: boolean;
};

export type PhonePageInputs = {
  /** Window, from `useWindowDimensions`. */
  width: number;
  height: number;
  /** The larger of the two side insets — the page stays centred. */
  sideInset: number;
  /** iOS's floating header height while the chrome is up; 0 otherwise. */
  navPad: number;
  /**
   * The page-header row's height — `HEADER_RESERVE` in fullscreen, where
   * the row is drawn, `PAGE_TOP_GAP` out of it, where it is not. Defaults
   * to the reserve so a caller that has not decided still gets a page
   * that fits.
   */
  headerReserve?: number;
  /**
   * What stays below the page — `FOOTER_GAP` in fullscreen, where the
   * default is, `PAGE_FOOTER_GAP` out of it.
   */
  footerGap?: number;
  /**
   * The measured pager viewport, or 0 while it has not been measured.
   *
   * THE MINI PLAYER IS NOT SUBTRACTED FROM THIS, and an earlier version
   * that also subtracted a `playerReserve` was measurably wrong. The
   * player is a plain flex sibling BELOW the list, so the moment it
   * mounts the list is re-measured shorter by exactly the player's
   * height: taking it off again reserved the same 68dp twice and opened
   * a void between the page medallion and the player card.
   */
  listH: number;
  /**
   * Upright, but the page should take the full width and scroll rather
   * than be fitted to the height — set beside an iPhone's vertical bar,
   * where a height-fitted page leaves a band of nothing either side.
   */
  fillWidth?: boolean;
};

/** One pager item = the list viewport, in the window less the cutout. */
export function phonePageWidth(width: number, sideInset: number): number {
  return width - sideInset * 2;
}

/**
 * The geometry these inputs describe, or null while the list is unmeasured.
 * Pure, so a rotation can be replayed in a test and the publications
 * counted.
 */
export function phonePageGeometry(
  input: PhonePageInputs,
): PhonePageGeometry | null {
  if (!(input.listH > 0)) return null;
  const scrolling = input.width > input.height || input.fillWidth === true;
  const pageWidth = phonePageWidth(input.width, input.sideInset);
  // No footer to reserve for. The one page that still draws one — the
  // end of a khatmah portion — takes its own difference out of its own
  // column, because a footer on one page is not a reason to shorten six
  // hundred and three others. Reserving for chrome that is not there is
  // the same bug as not reserving for chrome that is.
  const chromeH =
    input.navPad +
    (input.headerReserve ?? HEADER_RESERVE) +
    (input.footerGap ?? FOOTER_GAP);
  const textWidth = scrolling
    ? Math.min(pageWidth - H_PADDING * 2, input.height * LANDSCAPE_ZOOM)
    : pageWidth - H_PADDING * 2;
  return {
    pageWidth: Math.round(pageWidth),
    // Whole dp, both of them. A sub-pixel wobble in a measurement is enough
    // to give the page a different box, which re-lays out all fifteen
    // lines to produce a page nobody could tell apart from the one on
    // screen.
    textWidth: Math.round(textWidth),
    viewportH: Math.round(input.listH - chromeH),
    scrolling,
  };
}

/** Two geometries that would lay the page out identically have one key. */
export function geometryKey(g: PhonePageGeometry | null): string {
  if (!g) return '';
  return `${g.pageWidth}:${g.textWidth}x${g.viewportH}${g.scrolling ? 's' : 'f'}`;
}

/**
 * Does this geometry belong to the list on screen?
 *
 * ── WHAT A ROTATION LOOKED LIKE WITHOUT THIS ──────────────────────────
 *
 * The pager's items are exactly one viewport wide and its scroll offset is
 * a multiple of that width. A rotation changes the width immediately, and
 * the offset is corrected a frame later (`reanchor`, in an effect) — so in
 * between, a landscape-wide viewport was showing an offset computed for a
 * portrait-wide item: TWO pages side by side, sliding into one. Reported
 * as the reader looking fragile, and it is: nothing about a phone muṣḥaf
 * should ever show a spread.
 *
 * The reader covers the pager in the page colour while the answer is no.
 * The platform is cross-fading the rotation over the top of it anyway.
 */
export function phoneGeometryFits(
  g: PhonePageGeometry | null,
  pageWidth: number,
): g is PhonePageGeometry {
  return g != null && g.pageWidth === Math.round(pageWidth);
}

/**
 * A value, once it has stopped changing.
 *
 * Holds the last published value through a burst — the page keeps drawing
 * at the size it has — and publishes the new one `quietMs` after the last
 * change. The first value waits too: on iOS the header reports an estimate
 * before its measured height, and a first page laid out against the
 * estimate was a second layout waiting to happen. The push transition is
 * longer than the wait, so nobody sees it.
 *
 * `key` says which values would lay the page out identically. It is what
 * the comparison runs on, because the reader builds a fresh object every
 * render, and re-arming the timer for an identical geometry would push the
 * publication out for as long as the reader kept rendering — which, during
 * recitation, is for ever.
 */
export function useSettledValue<T>(
  raw: T | null,
  key: (value: T | null) => string,
  quietMs: number = GEOMETRY_QUIET_MS,
): T | null {
  const [settled, setSettled] = useState<T | null>(null);
  const rawKey = key(raw);
  const settledKey = key(settled);
  useEffect(() => {
    if (raw == null || rawKey === settledKey) return;
    const id = setTimeout(() => setSettled(raw), quietMs);
    return () => clearTimeout(id);
    // Keyed on the VALUE, not the object — see above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawKey, settledKey, quietMs]);
  return settled;
}

/** The phone page's geometry, once it has stopped changing. */
export function useSettledGeometry(
  raw: PhonePageGeometry | null,
  quietMs: number = GEOMETRY_QUIET_MS,
): PhonePageGeometry | null {
  return useSettledValue(raw, geometryKey, quietMs);
}

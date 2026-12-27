/**
 * WHERE THE PAGE-TURN BUTTONS GO ON A PHONE ON ITS SIDE, IN FULLSCREEN.
 *
 * The iPad, the Mac and the browser have had a ‹ and a › at the edges of
 * the spread since the desktop port. A phone on its side reads the page as
 * a zoomed column that scrolls up and down, with an empty margin either
 * side of it, and turning the page meant a sideways swipe across a column
 * that was also being scrolled. The buttons go in those margins: fixed to
 * the window, so they stay put while the column scrolls under them, and
 * each one centred in the space between the edge of the display and the
 * text.
 *
 * Two things can take that centre away:
 * - a camera cutout (or the system bar) at that edge: the reader pads it
 *   off (`padLeft`/`padRight`), and a button half under a lens cannot be
 *   pressed — so the centre moves inward just far enough to clear it;
 * - a margin too narrow for the button: then there is no button on that
 *   side, rather than one drawn over the words.
 *
 * A phone with a punch-hole camera in the middle of its top edge has it,
 * on its side, in the middle of the left or right edge: there the buttons
 * are put on the camera's line rather than the pager's middle (the two
 * differ by the gesture bar under the pager), so the lens and the buttons
 * read as one row — see the reader's `turnTop`.
 *
 * WHILE A RECITATION PLAYS, OR ONE IS LISTENED TO, its controls stand in the right margin, on the
 * right in every language as the page's own order is, and both buttons go
 * down under them, the left one too so that the two stay a pair. They were a
 * pill over the foot of the page, which covered its last lines to say the
 * surah and the page that the row at the top already says.
 *
 * Pure, and measured in the pager's own box (the window less the side
 * padding), which is where the buttons are drawn.
 */

/** The button, as the spread reader draws it. */
export const TURN_BUTTON_W = 40;
export const TURN_BUTTON_H = 48;
/** The upright bar: four buttons in a column (recite/pageBar.tsx). */
export const RAIL_W = 42;
export const RAIL_BUTTON_H = 36;
export const RAIL_GAP = 8;
export const RAIL_PAD = 6;
export const RAIL_H = 4 * RAIL_BUTTON_H + 3 * RAIL_GAP + 2 * RAIL_PAD;
/** The tall one, a Hifz review's: up to five and how far it is, closer together. */
export const TALL_BUTTON_H = 34;
export const TALL_GAP = 3;
export const TALL_LINE_H = 14;
export const TALL_RAIL_H = 5 * TALL_BUTTON_H + TALL_LINE_H + 5 * TALL_GAP + 2 * RAIL_PAD;
/** Between the bar and the page button under it. */
const RAIL_TO_BUTTON = 14;
/** Air kept between the button and the text, and the button and a cutout. */
const AIR = 4;

export type TurnButtonPlacement = {
  /** Offset of the left button from the pager's left edge, or null. */
  left: number | null;
  /** Offset of the right button from the pager's right edge, or null. */
  right: number | null;
};

export function landscapeTurnButtons({
  padLeft,
  padRight,
  pageWidth,
  textWidth,
  cutoutLeft = 0,
  cutoutRight = 0,
  buttonWidth = TURN_BUTTON_W,
}: {
  /** The reader's left padding (cutout, vertical bar), physical. */
  padLeft: number;
  /** The reader's right padding, physical. */
  padRight: number;
  /** The pager's width — the window less both paddings. */
  pageWidth: number;
  /** The text column's width; it is centred in the pager. */
  textWidth: number;
  /** How far a camera at the left edge reaches in, from the display's edge. */
  cutoutLeft?: number;
  /** The same at the right edge. */
  cutoutRight?: number;
  /** What is to be placed: the page button, or the player's bar. */
  buttonWidth?: number;
}): TurnButtonPlacement {
  const margin = Math.max(0, (pageWidth - textWidth) / 2);
  const side = (pad: number, cutout: number): number | null => {
    // The text's edge, measured from the display's edge.
    const textEdge = pad + margin;
    const half = buttonWidth / 2;
    // Clear of the cutout where there is one; clear of the text always.
    // A camera the buttons share a line with (see `classifySideCutout`)
    // may not be padded off in fullscreen: its own depth counts too.
    const clear = Math.max(pad, cutout);
    const lo = clear > 0 ? clear + half + AIR : half;
    const hi = textEdge - half - AIR;
    if (hi < lo) return null;
    const centre = Math.min(hi, Math.max(lo, textEdge / 2));
    // Back into the pager's box, as the offset of the button's outer side.
    return centre - half - pad;
  };
  return { left: side(padLeft, cutoutLeft), right: side(padRight, cutoutRight) };
}

/**
 * How far down the player's bar starts, and the page buttons under it: the
 * two of them in the middle of what is left under the row at the top, whose
 * ✕ is in the same corner. Null where the window is too short for both.
 */
export function railStack({ pagerH, header, height = RAIL_H }: { pagerH: number; header: number; height?: number }): { rail: number; button: number } | null {
  const both = height + RAIL_TO_BUTTON + TURN_BUTTON_H;
  const free = pagerH - header - both - AIR;
  if (free < 0) return null;
  const rail = Math.round(header + free / 2);
  return { rail, button: rail + height + RAIL_TO_BUTTON };
}

/** Where a bar of either height stands, and the page buttons under it. */
export type RailPlaces = Record<'four' | 'tall', { rail: number; button: number }>;

export function railPlaces(room: { pagerH: number; header: number }): RailPlaces | null {
  const four = railStack(room);
  const tall = railStack({ ...room, height: TALL_RAIL_H });
  return four && tall ? { four, tall } : null;
}

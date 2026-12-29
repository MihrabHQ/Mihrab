/**
 * How a wide window is used: a bar down its side for the tabs, and pages of
 * two columns. Decided by width alone, so a tablet, a Mac, a browser and the
 * Windows and Linux app agree; no phone is this wide held upright, and the
 * readers that turn have no bar.
 *
 *   under 900     the tabs along the foot, one column
 *   from 900      the bar as icons
 *   from 1100     the bar with their names
 *
 * A Mac draws the app's points at about three quarters, so there each is as
 * many of the Mac's own.
 */
import { createContext, useContext } from 'react';
import { IS_MAC_CATALYST } from './desktop';
import { useFoldPosture } from '../native/FoldPosture';
import { useVerticalBar } from '../native/VerticalBar';
import { HOME_DASHBOARD_MIN_WIDTH } from './breakpoints';
import { useWindowSize } from './windowSize';

const MAC = IS_MAC_CATALYST ? 1.3 : 1;
const of = (points: number) => Math.round(points * MAC);

export const SIDE_ICONS_FROM = of(900);
export const SIDE_NAMES_FROM = of(1100);
export const SIDE_ICONS_WIDTH = of(76);
export const SIDE_NAMES_WIDTH = of(196);

export type SideBarKind = 'names' | 'icons';

export function sideBarFor(windowWidth: number): SideBarKind | null {
  if (windowWidth >= SIDE_NAMES_FROM) return 'names';
  return windowWidth >= SIDE_ICONS_FROM ? 'icons' : null;
}

export const sideBarWidth = (kind: SideBarKind | null): number =>
  kind === 'names' ? SIDE_NAMES_WIDTH : kind === 'icons' ? SIDE_ICONS_WIDTH : 0;

/** Whether the tabs are in the bar at the window's side (navigation/SideBar.tsx), for whoever draws them otherwise. */
export const SideBarUp = createContext(false);
export const useSideBarUp = (): boolean => useContext(SideBarUp);

/**
 * Whether Today is the wide page and not a phone's column: beside the bar it
 * always is, whatever the bar left of the window (an iPad on its side had
 * 1010 of its 1210 points, under the width asked of a window without one).
 */
export function useDashboard(): boolean {
  const { width } = useWindowSize();
  return useSideBarUp() || width >= HOME_DASHBOARD_MIN_WIDTH;
}

/** From this much room a page stands in two columns. */
export const SPLIT_FROM = of(800);
/** The two together stop growing here, and stand in the middle. */
export const SPLIT_MAX = of(1280);
export const SPLIT_GAP = of(24);
const FIRST_MIN = of(360);
const FIRST_MAX = of(480);

export type Split = {
  on: boolean;
  /** Both columns and the gap between them. */
  width: number;
  /** The column that is chosen from, and the one that holds what was chosen. */
  first: number;
  second: number;
};

export function splitOf(room: number): Split {
  const width = Math.min(room - 2 * SPLIT_GAP, SPLIT_MAX);
  if (room < SPLIT_FROM) return { on: false, width: room, first: room, second: room };
  const first = Math.round(Math.max(FIRST_MIN, Math.min(FIRST_MAX, width * 0.4)));
  return { on: true, width, first, second: width - SPLIT_GAP - first };
}

/**
 * The room is the page's own: the window less the bar at its side. A phone
 * that opens is as wide, and keeps one column where it lays the page out
 * itself: beside its vertical bar (iPhone Duo), and on one side of the hinge
 * while it stands half open like a book.
 */
export function useSplit(): Split {
  const { width } = useWindowSize();
  const own = useVerticalBar() != null;
  const book = useFoldPosture()?.kind === 'book';
  return own || book ? { on: false, width, first: width, second: width } : splitOf(width);
}

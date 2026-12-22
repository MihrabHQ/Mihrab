/**
 * The vertical bar — iPhone Duo, iOS 27.1.
 *
 * On a phone with one, the system moves the status bar off the top edge into
 * a column down one side: the camera, the clock and the status icons at its
 * top, and below them room the system means for the app's own bars (a native
 * tab bar moves there by itself). The column is a safe-area inset on that
 * side, and the page ran under it — chips and text behind the clock.
 *
 * So, on such a phone: every page keeps clear of the column (`useVerticalBarInsets`),
 * Today's sky alone runs under it (the hero is the one surface the status bar is
 * meant to sit on), and the tab bar is drawn IN the column (`VerticalTabBar`)
 * rather than along the bottom.
 *
 * What the column is comes from UIKit (ios/PrayerApp/MihrabVerticalBar.m):
 * the edge (`UITraitCollection.verticalBarEdge`), the band's width (the
 * safe-area inset on that edge) and how far down its occluded top reaches
 * (`reservedRegionsOfKind: occlusionRegionKind`). Everywhere else — Android,
 * older iOS, an SDK without the API — there is no bar and nothing changes.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { AppState, Dimensions, Platform } from 'react-native';
import { isMacCatalyst } from '../responsive/breakpoints';
import NativeMihrabVerticalBar from './specs/NativeMihrabVerticalBar';
import { nativeModule } from './nativeModule';

export type VerticalBar = {
  /** The physical edge the column is on. */
  side: 'left' | 'right';
  /** The column's width, in points (the safe-area inset on that edge). */
  width: number;
  /** Where the occluded top (camera, clock, status icons) ends, in points from the window's top. */
  occludedTo: number;
};

type Reading = {
  edge: 'left' | 'right' | null;
  safe?: { top: number; left: number; bottom: number; right: number };
  regions?: { x: number; y: number; width: number; height: number }[];
};

/**
 * iPhone only. Android has no such bar, and the iPad and the Mac are kept
 * exactly as they were: with no module the bar is null everywhere, and every
 * vertical-bar layout in the app is keyed on it (AGENTS.md §8).
 */
const Native: { read?: () => Promise<Reading> } | undefined =
  Platform.OS === 'ios' && !Platform.isPad && !isMacCatalyst
    ? nativeModule(NativeMihrabVerticalBar, 'MihrabVerticalBar')
    : undefined;

/** From the native reading: a bar, or null when there is none (or it is not on a side). */
export function verticalBarFrom(r: Reading | null | undefined, windowWidth: number): VerticalBar | null {
  if (!r || (r.edge !== 'left' && r.edge !== 'right') || !r.safe) return null;
  const width = r.edge === 'left' ? r.safe.left : r.safe.right;
  if (!(width > 0)) return null;
  // The occluded regions in the column: the ones that touch its edge.
  const inColumn = (r.regions ?? []).filter(g =>
    r.edge === 'right' ? g.x + g.width >= windowWidth - width : g.x <= width,
  );
  const occludedTo = inColumn.reduce((m, g) => Math.max(m, g.y + g.height), r.safe.top);
  return { side: r.edge, width, occludedTo };
}

let current: VerticalBar | null = null;
const listeners = new Set<(b: VerticalBar | null) => void>();

function same(a: VerticalBar | null, b: VerticalBar | null) {
  return a === b || (!!a && !!b && a.side === b.side && a.width === b.width && a.occludedTo === b.occludedTo);
}

/**
 * How long after a reading without the clock's region to read again.
 *
 * On a first launch the system can report the bar — its side and width —
 * before the region the camera, the clock and the status icons take at its
 * top. Read once, that left `occludedTo` at the top of the screen until the
 * next launch: Today's location, Qibla and Settings buttons under the clock,
 * and touches on them the system's (22 December 2026). So a bar without a
 * region is read again, a few times, until it has one. A phone without a
 * bar is never read again.
 */
export const REREAD_AFTER_MS: readonly number[] = [100, 250, 500, 1000, 2000, 4000];

/** Is this a bar whose clock has not been measured yet? */
export function barLacksClock(bar: VerticalBar | null, r: Reading | null | undefined): boolean {
  return bar != null && bar.occludedTo <= (r?.safe?.top ?? 0);
}

let reread: ReturnType<typeof setTimeout> | null = null;

async function refresh(attempt = 0) {
  if (!Native?.read) return;
  try {
    const reading = await Native.read();
    const next = verticalBarFrom(reading, Dimensions.get('window').width);
    if (reread) clearTimeout(reread);
    reread =
      barLacksClock(next, reading) && attempt < REREAD_AFTER_MS.length
        ? setTimeout(() => refresh(attempt + 1), REREAD_AFTER_MS[attempt])
        : null;
    if (same(next, current)) return;
    current = next;
    listeners.forEach(l => l(next));
  } catch {
    // No reading: keep what we had.
  }
}

if (Native?.read) {
  refresh();
  // A rotation or a fold changes the column; so can returning to the app.
  // The safe area settles a frame after the window does, so read twice.
  Dimensions.addEventListener('change', () => {
    refresh();
    setTimeout(() => refresh(), 250);
  });
  AppState.addEventListener('change', s => {
    if (s === 'active') refresh();
  });
}

/** The vertical bar, or null on every device without one. */
export function useVerticalBar(): VerticalBar | null {
  const [bar, setBar] = useState(current);
  useEffect(() => {
    listeners.add(setBar);
    setBar(current);
    return () => {
      listeners.delete(setBar);
    };
  }, []);
  return bar;
}

/** Padding that keeps a page clear of the column: `{ paddingRight: w }`, `{ paddingLeft: w }`, or nothing. — rtl-safe: the bar is on a physical side */
export function useVerticalBarInsets(): { paddingLeft?: number; paddingRight?: number } | null { // rtl-safe: the vertical bar is on a physical side
  const bar = useVerticalBar();
  if (!bar) return null;
  return bar.side === 'right' ? { paddingRight: bar.width } : { paddingLeft: bar.width }; // rtl-safe: the vertical bar is on a physical side
}

/**
 * A page's own buttons in the column, above the tabs — Today's location and
 * Qibla. Drawn by the tab bar (VerticalTabBar), which owns the column; the
 * page hands them over while it is the one on show, and takes them back.
 */
let actions: ReactNode = null;
const actionListeners = new Set<(n: ReactNode) => void>();

export function setVerticalBarActions(node: ReactNode): void {
  actions = node;
  actionListeners.forEach(l => l(node));
}

export function useVerticalBarActions(): ReactNode {
  const [node, setNode] = useState<ReactNode>(actions);
  useEffect(() => {
    actionListeners.add(setNode);
    setNode(actions);
    return () => {
      actionListeners.delete(setNode);
    };
  }, []);
  return node;
}

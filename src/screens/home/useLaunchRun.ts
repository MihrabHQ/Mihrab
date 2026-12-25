import type { IntervalRail } from './heroRail';
import { useLaunchWarp, type WarpStart } from '../../boot/launchWarp';
import { useRef } from 'react';
import { Animated } from 'react-native';
import { useAppPalette } from '../../hooks/useAppPalette';

/** The sky's run as the app opens. */
export function useLaunchRun({
  reduceMotion,
  launchRunWanted,
  posed,
  rail,
  target,
}: {
  reduceMotion: boolean;
  launchRunWanted: boolean;
  posed: boolean;
  rail: IntervalRail | null;
  target: { name: string; at: Date; label?: string | undefined; };
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  /**
   * A cold start that opened on the kept picture of this screen draws the
   * hero first with the picture's numbers — the posed ones, at the prayer
   * — so the fade from picture to live is invisible, then runs them to
   * the live ones: src/boot/launchWarp.ts. Not for the posed twin, and
   * not with the setting off — then the hero is live from the first
   * frame and changes inside the fade.
   */
  const launchRun = useLaunchWarp(reduceMotion || !launchRunWanted, !posed, rail?.from.at.getTime() ?? null);
  /**
   * A PICTURE OF A PRAYER THAT HAS PASSED runs from THIS prayer's start.
   * The picture is kept posed at the prayer the hero was counting from
   * when the app was left; left in the background across a prayer, it
   * opens on a picture of the last one — "Dhuhr in 5h 26m" at a quarter
   * past two. Run from that, the hero swept from sunrise's sky to now,
   * the countdown from a number that was never this prayer's. The
   * picture is still what the fade opens on (there is no other), but the
   * run starts where every launch is meant to: at the start of the
   * interval the hero is in, the countdown whole, the rail empty, the sky
   * at the prayer's hour. Decided once, when the run is: the start must
   * not move under a run.
   */
  const ownStart = useRef<WarpStart | null>(null);
  const ownDecided = useRef(false);
  const pictured = launchRun?.start ?? null;
  if (!launchRun) {
    ownStart.current = null;
    ownDecided.current = false;
  } else if (!ownDecided.current) {
    ownDecided.current = true;
    // No picture at all (launchWarp.ts, `decide`), or a picture of a
    // prayer that has passed: the interval's own start.
    if (rail && (!pictured || pictured.targetAt !== target.at.getTime())) {
      ownStart.current = {
        remaining: Math.max(0, Math.floor((target.at.getTime() - rail.from.at.getTime()) / 1000)),
        pct: 0,
        at: rail.from.at.getTime(),
        targetAt: target.at.getTime(),
      };
    }
  }
  const warp = ownStart.current ?? pictured;
  const warpE = launchRun?.e ?? 1;
  /**
   * The run's sky is drawn off the JS thread (HeroSky, `SkyRunLayers`):
   * built once when the run is decided — the sky at a few keyframes from
   * the picture's hour to now — and driven by this one native value, the
   * run's eased progress, set once a frame below. Kept for the run and
   * let go when it is over, when the live sky takes over in one render.
   */
  const runProgress = useRef<Animated.Value | null>(null);
  if (!runProgress.current) runProgress.current = new Animated.Value(0, { useNativeDriver: true });
  /**
   * The hero's sky as drawn: the Sky theme's design — three stops, the
   * horizon's glow low in the sky, running into the page — in every look.
   * Under Sky, the chosen colours over a page that wears the hour; under
   * System, Light and Dark, Realistic's colours run into the page the
   * theme draws. (The real sky's two-stop gradient, which stopped at the
   * page with an edge, is what the other looks had before.)
   */
  const { palette: pagePalette } = useAppPalette();
  return { launchRun, warp, warpE, runProgress: runProgress as React.RefObject<Animated.Value>, pagePalette };
}

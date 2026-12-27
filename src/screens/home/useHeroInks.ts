import { type SkyFrame, type SkyPassage, skyInkAcross, HERO_SPAN, MUTED_INK_FLOOR, skyInkAt } from './skyModel';
import type { TrackFrame } from './trackModel';
import { useMemo, useState, useCallback } from 'react';
import type { LayoutChangeEvent } from 'react-native';

/** Minimal's line under the figures: how far above the block's foot its middle is, and its half height, as fractions of the sky. */
const MINIMAL_CAPTION_UP = 0.014;

const MINIMAL_CAPTION_SPAN = 0.012;

/** The hero's inks: each for the sky behind it. */
export function useHeroInks({
  yCountdown,
  yFoot,
  minimal,
  measured,
  frame,
  trackAt,
  minuteKey,
}: {
  yCountdown: number;
  yFoot: number;
  minimal: boolean;
  measured: boolean;
  frame: SkyFrame;
  trackAt: (at: Date, passage: SkyPassage) => TrackFrame | null;
  minuteKey: number;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  /**
   * The figures' ink. Under Minimal the prayer's name and time stand
   * under the figures in the same ink, at the block's foot: one ink for
   * the two, scored by each one's own floor (`skyInkAcross`) — at dusk
   * the figures stand on the ember and the line under them on the darker
   * sky below it, and the ink that suited the figures alone left the
   * line at 3.4:1.
   */
  const yCaption = Math.max(yCountdown, yFoot - MINIMAL_CAPTION_UP);
  const ink = useMemo(
    () =>
      minimal && measured
        ? skyInkAcross(frame, [
            { y: yCountdown, span: HERO_SPAN.countdown, floor: 3 },
            { y: yCaption, span: MINIMAL_CAPTION_SPAN, floor: MUTED_INK_FLOOR },
          ])
        : skyInkAt(frame, yCountdown, HERO_SPAN.countdown),
    [frame, yCountdown, yCaption, minimal, measured],
  );
  /**
   * The Track look (trackModel.ts): the band as a chart of the sky, from
   * the reader's coordinates — nothing without them, when the painted sky
   * stands. Once a minute, with the frame: the body moves on the engine's
   * tick, the ring at the next prayer, the track once a day. By night the
   * band follows the moon from the evening's Maghrib to the morning's
   * sunrise; otherwise the sun over the local day.
   */
  const track = useMemo(
    () => trackAt(new Date(minuteKey * 60_000), frame.passage),
    [trackAt, minuteKey, frame.passage],
  );
  /**
   * Where a sky turns into a page of the other polarity (a night sky over
   * the Light theme's page, a day's over the Dark's) it does so under the
   * block, in the last of the hero. The rail and its two names are the
   * block's foot: on the sky, not in the turn. Sampled across the turn,
   * the foot's ink came out the PAGE's — a black rail and black names on
   * a night sky, every night under Light — so there it is taken from the
   * sky just above the turn.
   */
  const turnAt = frame.turnAt ?? null;
  const yFootInk = turnAt != null ? Math.min(yFoot, turnAt - HERO_SPAN.foot) : yFoot;
  const inkFoot = useMemo(() => skyInkAt(frame, yFootInk, HERO_SPAN.foot), [frame, yFootInk]);
  /**
   * Minimal stacks the countdown, its line and the rail in the middle of
   * the page, and the rail took the foot's ink while the figures over it
   * took the middle's: on an evening sky, where the glow's band lies
   * between them, white figures stood over a black rail. One stack, one
   * ink — the figures'. The full page keeps the rail at the foot, in the
   * foot's.
   */
  const railInk = minimal ? ink : inkFoot;
  /**
   * Minimal's footer is at the page's foot, far under the block's, and it
   * was inked for the block's foot: dark words on the night band under an
   * evening sky. Its own ink, at where it is.
   */
  const [footerAt, setFooterAt] = useState<number | null>(null);
  const onFooterLayout = useCallback((e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    const mid = Math.round(y + height / 2);
    setFooterAt(prev => (prev === mid ? prev : mid));
  }, []);
  return { ink, track, railInk, footerAt, onFooterLayout };
}

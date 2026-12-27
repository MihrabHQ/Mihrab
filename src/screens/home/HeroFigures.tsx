/**
 * The hero's countdown, and the one part of it that turns with the seconds.
 *
 * The hero itself — the sky, the chips, the eyebrow, the rail — is reckoned
 * from its minute (useHeroClock.ts), and nothing in it changes between two of
 * them. The seconds do, inside the last hour (Minimal: the last minutes), so
 * the line that shows them keeps its own clock while they are on show and
 * draws itself alone. The whole hero was worked out again every second of the
 * day for them before, through the hours in which no second was shown.
 *
 * The minute beside the seconds is read from the same clock, so "5m 00s" is
 * followed by "4m 59s" in one draw and never by a frame of "4m 00s".
 */
import React, { memo, useLayoutEffect, useState, type MutableRefObject } from 'react';
import { Text, type TextProps } from 'react-native';
import type { WarpStart } from '../../boot/launchWarp';
import { TABULAR_MAX_FONT_SCALE, tabularNumeralStyle } from '../../theme/textScale';
import { countdownPieces } from '../../utils/prayerTimes';
import { styles } from './todayCardStyles';

/** The hair space (U+200A) between a figure and its unit letter. */
const UNIT_HAIR = '\u200A';

/** Milliseconds to the clock's next whole second. */
export function toNextSecond(nowMs: number): number {
  return 1000 - (((nowMs % 1000) + 1000) % 1000);
}

/**
 * The seconds left, on the clock's own seconds while they are shown;
 * otherwise what the hero worked out on its minute.
 */
export function useSecondsLeft({
  running,
  remaining,
  targetMs,
  secondsUnder,
  shown,
}: {
  /** The hero is in front of someone, live, and not in a launch run (which hands its own figures in). */
  running: boolean;
  remaining: number;
  targetMs: number;
  secondsUnder: number;
  shown?: MutableRefObject<WarpStart | null>;
}): number {
  // From a minute before they show: the hero's own figure is up to a minute old.
  const near = running && remaining <= secondsUnder + 60;
  const [read, setRead] = useState<{ targetMs: number; left: number } | null>(null);
  // A layout effect: the first reading is on show with the draw it belongs
  // to, not one frame after it.
  useLayoutEffect(() => {
    if (!near) return undefined;
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = Date.now();
      const left = Math.max(0, Math.floor((targetMs - now) / 1000));
      setRead({ targetMs, left });
      // What is on show, for a return after time away to run from.
      if (shown?.current) shown.current = { ...shown.current, remaining: left, at: now };
      id = setTimeout(tick, toNextSecond(now));
    };
    tick();
    return () => {
      clearTimeout(id);
      setRead(null);
    };
  }, [near, targetMs, shown]);
  return near && read && read.targetMs === targetMs ? read.left : remaining;
}

export const HeroFigures = memo(function HeroFigures({
  running,
  remaining,
  targetMs,
  secondsUnder,
  shown,
  units,
  rtl,
  minimal,
  expanded,
  countdownSize,
  secondsSize,
  ink,
  mutedInk,
  unitStyle,
  secondsUnitStyle,
  onTextLayout,
}: {
  running: boolean;
  remaining: number;
  targetMs: number;
  secondsUnder: number;
  shown?: MutableRefObject<WarpStart | null>;
  units: { hour: string; minute: string; second: string };
  rtl: boolean;
  minimal: boolean;
  expanded: boolean;
  countdownSize: number;
  secondsSize: number;
  ink: string;
  mutedInk: string;
  unitStyle: TextProps['style'];
  secondsUnitStyle: TextProps['style'];
  onTextLayout: TextProps['onTextLayout'];
}) {
  const left = useSecondsLeft({ running, remaining, targetMs, secondsUnder, shown });
  const pieces = countdownPieces(left, units);
  // Latin units are a clock run, read left to right whatever the app's
  // language; a language's own letters ("س") are read in its direction.
  const unitLang = /^[a-z]*$/i.test(units.hour) ? 'en-US' : undefined;
  // Precision follows the distance: the seconds are kept inside the last
  // hour on the full page, and under Minimal only inside the last minutes,
  // where the page quickens as the prayer comes.
  const showSeconds = left < secondsUnder;
  return (
    <Text
      style={[
        styles.heroCountdownLine,
        minimal && styles.heroCountdownLineMinimal,
        tabularNumeralStyle,
        // Right to left only when the units are the language's own
        // letters. Urdu's are Latin ("h", "m"), and a right-to-left
        // paragraph of separate spans set "2h 52m" as "h 52m 2" on
        // iOS — the hours' unit on the minutes. A Latin clock run
        // reads left to right (`unitLang`).
        { writingDirection: rtl && !unitLang ? 'rtl' : 'ltr' },
      ]}
      numberOfLines={1}
      maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}
      accessibilityLanguage={unitLang}
      onTextLayout={onTextLayout}>
      {/* THE FIGURES CARRY THE LINE; THE UNITS ONLY CONFIRM. The unit
          letters used to be set in the digits' own size and ink, and
          "5h 49m" read as five marks of equal weight. Each unit is now
          a span of its own — under half the size, in the muted ink, on
          the same baseline — so the eye reads "5 49" and the letters
          only say which is which, as a clock's small caps do. */}
      <Text
        style={[
          styles.heroCountdown,
          { fontSize: countdownSize },
          minimal && styles.heroCountdownMinimal,
          expanded && styles.heroCountdownExpanded,
          { color: ink },
        ]}>
        {/* A hair of space before each unit: the figures are tracked
            tight (−1.5), which pulls the letter under the last digit's
            overhang — a "4" and an "h" touched. The hair space is the
            figures' own size, a tenth of an em, and unlike a margin it
            survives inside one line of nested text. */}
        {pieces.hours ? (
          <>
            {pieces.h}
            {UNIT_HAIR}
            <Text style={unitStyle}>{units.hour}</Text>
            {' '}
          </>
        ) : null}
        {pieces.m}
        {UNIT_HAIR}
        <Text style={unitStyle}>{units.minute}</Text>
      </Text>
      {/* The seconds come and go with the distance: on the full page
          inside the last hour, under Minimal inside the last minutes
          (`showSeconds`) — three units ticking at once never looked
          still, and a second only means something close in. */}
      {showSeconds ? (
        <Text
          style={[
            styles.heroSeconds,
            { fontSize: secondsSize },
            expanded && styles.heroSecondsExpanded,
            { color: mutedInk },
          ]}>
          {' '}
          {pieces.s}
          {UNIT_HAIR}
          <Text style={secondsUnitStyle}>{units.second}</Text>
        </Text>
      ) : null}
    </Text>
  );
});

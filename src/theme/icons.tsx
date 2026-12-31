/**
 * Iconography system — task #37.
 *
 * The app uses `react-native-svg` (already a dep) for icons rather than a
 * pre-built icon library — keeps the bundle slim and lets us hand-tune
 * a small set for the unique islamic-art accents (crescent, mihrab arch,
 * geometric star).
 *
 * Two layers:
 *
 *   • Generic-utility icons (calendar, compass, settings) — already in
 *     `src/components/HeaderToolbarIcons.tsx`. Style = stroked,
 *     2 px width, 24 px viewBox, monochrome via `color` prop.
 *
 *   • App-specific motifs — declared here as inline SVG component factories.
 *     Used for the seasonal treatments (#41) and the empty-state
 *     illustrations (#42).
 *
 * Style guide:
 *   • All icons rendered as 24 × 24 by default.
 *   • Stroke width 2, line caps round, line joins round.
 *   • Single-color via `color` prop — never multi-color (principle 4:
 *     "the app shouldn't shout").
 *   • Triangle-trick borders (`borderLeftWidth + transparent`) require a
 *     `// rtl-safe: triangle geometry` comment per task #14 conventions.
 */

import * as React from 'react';
import type { ColorValue } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { useLayoutRtl } from '../i18n/useLayoutRtl';

/**
 * `color` is REQUIRED, and that is the whole point.
 *
 * Every icon here used to default it to '#000'. A default that is a
 * colour is a default that is wrong half the time: an icon whose colour
 * nobody passed painted itself black, which is invisible on a night
 * ground and was never what anyone meant — it was what they got for
 * forgetting. Nothing in the app was relying on it (checked: no call
 * site omits the prop), so the default is gone and the type asks for the
 * one thing an icon cannot decide for itself.
 */
type IconProps = { size?: number; color: ColorValue };

/**
 * Settings gear — the ONE gear in the app (v2.8.5).
 *
 * There used to be two: this cog in the Home header toolbar, and a
 * sun-burst approximation drawn inline for the Settings tab. Side by side
 * in the same app they read as two different destinations, and the burst
 * reads as brightness before it reads as settings. The header gear is now
 * the shared one; the tab uses it too.
 *
 * Lucide's cog outline — a toothed ring, not a flower, which survives
 * being drawn at 22pt on a tab bar.
 */
export function SettingsGearIcon({
  size = 24,
  color,
  strokeWidth = 2,
}: IconProps & { strokeWidth?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no">
      <Path
        d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Open mushaf — the Quran shortcut's hero icon (v2.7.30). An open book
 *  with soft text-line hints on each page and a rehl-style base notch so
 *  it reads as a mushaf, not a generic book. Stroked, single-color, per
 *  the style guide. */
export function QuranBookIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {/* Open covers, drawn as one mirrored outline. */}
      <Path
        d="M12 6C10.6 4.6 8.6 4 6.4 4 5 4 3.7 4.3 2.5 4.8V19c1.2-.5 2.5-.8 3.9-.8 2.2 0 4.2.7 5.6 2 1.4-1.3 3.4-2 5.6-2 1.4 0 2.7.3 3.9.8V4.8C20.3 4.3 19 4 17.6 4 15.4 4 13.4 4.6 12 6Z"
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Spine */}
      <Path
        d="M12 6v14.2"
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      {/* Ayah-line hints, two per page. */}
      <Path
        d="M5.2 8.5c1.3-.25 2.6-.15 3.9.3M5.2 11.3c1.3-.25 2.6-.15 3.9.3M18.8 8.5c-1.3-.25-2.6-.15-3.9.3M18.8 11.3c-1.3-.25-2.6-.15-3.9.3"
        fill="none"
        stroke={color}
        strokeWidth={1.4}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Crescent moon — used for Ramadan banner, dynamic icon variant.
 *  Geometric, never decorative wallpaper (principle 2: reverent, not heavy). */
export function CrescentIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"
        fill={color}
      />
    </Svg>
  );
}

/** Mihrab arch — used as a quiet header accent. */
export function MihrabArchIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M5 21V14a7 7 0 0114 0v7"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M5 21h14"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * Mihrab logo icon — matches the actual app launcher icon geometry.
 *
 * Outer pointed arch minus inner cutout rendered with evenodd fill rule so the
 * interior is transparent (shows the header/theme background through it).
 * An eight-pointed star sits inside the niche.
 *
 * Paths derived from branding/01_mihrab.svg (1024×1024 canvas), scaled to a
 * 24×24 viewBox with 14 px arch width and 1.5 px top padding.
 *
 * Use when the full brand mark is needed — e.g. the home screen header title.
 */
export function MihrabLogoIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {/* Arch frame: outer arch - inner cutout (evenodd → centre is transparent) */}
      <Path
        // Outer: M5 22.5 ... Z  Inner: M6.7 21.4 ... Z
        d="M5 22.5 L5 10.2 Q5 6.5 8.4 4.3 L12 1.5 L15.6 4.3 Q19 6.5 19 10.2 L19 22.5 Z M6.7 21.4 L6.7 10.5 Q6.7 7.4 9.6 5.6 L12 3.7 L14.4 5.6 Q17.3 7.4 17.3 10.5 L17.3 21.4 Z"
        fillRule="evenodd"
        fill={color}
      />
      {/* Eight-pointed star — two overlapping squares rotated 45° apart.
          Centred at (12, 13.7), half-side 2.5 px. */}
      <Path
        d="M9.5 11.2 H14.5 V16.2 H9.5 Z"
        fill={color}
      />
      <Path
        d="M9.5 11.2 H14.5 V16.2 H9.5 Z"
        fill={color}
        transform="rotate(45, 12, 13.7)"
      />
    </Svg>
  );
}

/** 8-pointed star — Islamic geometric motif used as Eid flourish.
 *  Reverent accent only — never tiled, never used as background. */
export function EightPointStarIcon({ size = 24, color }: IconProps) {
  // Two overlaid squares rotated 45° → 8-point star.
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2l3 6 6 1.5-4.5 4.5 1.5 6-6-3-6 3 1.5-6L3 9.5 9 8z"
        fill={color}
      />
    </Svg>
  );
}

/** Tasbih beads — small line of 5 dots used for the Tasbih nav button. */
export function TasbihIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {[4, 8, 12, 16, 20].map((cx, i) => (
        <Circle
          key={i}
          cx={cx}
          cy={12}
          r={2}
          fill={i === 2 ? color : 'none'}
          stroke={color}
          strokeWidth={1.5}
        />
      ))}
    </Svg>
  );
}

/**
 * Hadith — the Kutub al-Sittah on a shelf: two upright spines and a third
 * volume leaning against them, one band across each spine. Stroke 1.8,
 * the Quran tab's weight, so the two libraries read as a pair.
 *
 * The leaning book is drawn by its corners rather than a transform: it
 * pivots 20° on its bottom-left corner until its top meets the middle
 * spine (13.2, 7.3).
 */
export function HadithBooksIcon({ size = 24, color }: IconProps) {
  const stroke = {
    fill: 'none',
    stroke: color,
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M3 4h4v16H3z" {...stroke} />
      <Path d="M3 8h4" {...stroke} />
      <Path d="M9.2 6h4v14h-4z" {...stroke} />
      <Path d="M9.2 10h4" {...stroke} />
      <Path d="M17.82 20L13.2 7.31l3.76-1.37 4.62 12.69z" {...stroke} />
      <Path d="M14.57 11.07l3.76-1.37" {...stroke} />
    </Svg>
  );
}

/** Open book — used for Quran nav button and reading-streak badge. */
export function BookIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M2 4.5A2.5 2.5 0 014.5 2H10v18H4.5A2.5 2.5 0 012 17.5V4.5z"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M22 4.5A2.5 2.5 0 0019.5 2H14v18h5.5a2.5 2.5 0 002.5-2.5V4.5z"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * A page of text with a second, smaller page behind it — "the same thing in
 * another language". The reader's switch between the muṣḥaf and the
 * translation view, where a word ("Tafsir", "Translation") in the header
 * was one more label competing with the page (redesign plan §4).
 */
export function TranslationIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M8 3.5h9A2.5 2.5 0 0119.5 6v9A2.5 2.5 0 0117 17.5H8A2.5 2.5 0 015.5 15V6A2.5 2.5 0 018 3.5z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M5.5 8.5H4A2.5 2.5 0 001.5 11v7A2.5 2.5 0 004 20.5h8a2.5 2.5 0 002.5-2.5v-1"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M9 8h7M9 11h7M9 14h4"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Pen — used for the journal nav tile (writing entries). Classic
 *  pen-tilted-up silhouette. */
export function PenIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {/* Pen body */}
      <Path
        d="M14.5 4l5.5 5.5-11 11H3v-6L14.5 4z"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Nib hint — diagonal line near the tip */}
      <Path
        d="M13 5.5l5.5 5.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Map pin / location marker — used for the "Use device location" CTA on
 *  the welcome / location-setup screen. */
export function MapPinIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 22s7-7.58 7-13a7 7 0 10-14 0c0 5.42 7 13 7 13z"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle
        cx={12}
        cy={9}
        r={2.5}
        fill="none"
        stroke={color}
        strokeWidth={2}
      />
    </Svg>
  );
}

/** Magnifying glass — used for the "Search city or coords" CTA. */
export function SearchIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle
        cx={11}
        cy={11}
        r={7}
        fill="none"
        stroke={color}
        strokeWidth={2}
      />
      <Path
        d="M16.5 16.5L21 21"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Mosque silhouette — used for the mosque-finder nav button and as the
 *  empty-state illustration for "no mosques found nearby." */
export function MosqueIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {/* dome */}
      <Path
        d="M6 12a6 6 0 1112 0"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
      {/* crescent atop dome */}
      <Circle cx={12} cy={3.5} r={1} fill={color} />
      {/* base wall */}
      <Path
        d="M3 12v9h18v-9"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* archway */}
      <Path
        d="M10 21v-3a2 2 0 014 0v3"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * Share — the node graph, not the box-and-arrow.
 *
 * Two conventions exist and they are platform-bound: iOS draws a square
 * with an arrow leaving the top, Android draws three connected nodes.
 * Mihrab ships one icon on both, so the question is which one is legible
 * to someone who does not use the other platform — and the node graph is,
 * because it depicts the idea (one thing going to others) rather than a
 * gesture out of one OS's visual language.
 *
 * Stroked at 2, round caps, single colour: the house style above.
 */
export function ShareIcon({
  size = 24,
  color,
}: {
  size?: number;
  // Wider than the shared `IconProps`, which types colour as a string.
  // This one is drawn in `palette.muted`, and on iOS that is a real
  // `PlatformColor('secondaryLabel')` rather than a hex — the whole
  // reason the palette types it as `ColorValue`.
  color?: ColorValue;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle
        cx={18}
        cy={5}
        r={3}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle
        cx={6}
        cy={12}
        r={3}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle
        cx={18}
        cy={19}
        r={3}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M8.59 13.51L15.42 17.49"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M15.41 6.51L8.59 10.49"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Two overlapping sheets — copy. Lucide's `copy`, at the stroke the rest
 * of these icons use.
 */
export function CopyIcon({ size = 24, color }: { size?: number; color?: ColorValue }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9 9h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V9z"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** A tick — the copy button's answer once the copy has landed. */
export function CheckIcon({ size = 24, color }: { size?: number; color?: ColorValue }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20 6 9 17l-5-5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Hifz — a heart above an open book: what is kept by heart. The heart
 * stands clear of the pages so it still reads as a heart at 15 px, where
 * one drawn on the spine ran into it and the whole read as a letter M.
 * Same 24 grid and stroke as the rest.
 */
export function HifzIcon({ size = 24, color }: { size?: number; color?: ColorValue }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 9.6C10.2 8.2 8.2 6.9 8.2 5c0-1.2.9-2.1 2-2.1.8 0 1.4.4 1.8 1 .4-.6 1-1 1.8-1 1.1 0 2 .9 2 2.1 0 1.9-2 3.2-3.8 4.6Z"
        fill={color}
      />
      <Path
        d="M2.5 13c3-.7 6.5-.3 9.5 1.6v6.6c-3-1.9-6.5-2.3-9.5-1.6V13ZM21.5 13c-3-.7-6.5-.3-9.5 1.6v6.6c3-1.9 6.5-2.3 9.5-1.6V13Z"
        stroke={color}
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Star — outline, or filled when `filled`. Same 24 grid and stroke as the rest. */
export function StarIcon({
  size = 24,
  color,
  filled = false,
}: {
  size?: number;
  color?: ColorValue;
  filled?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2.8l2.78 5.63 6.22.9-4.5 4.39 1.06 6.2L12 17.0l-5.56 2.92 1.06-6.2L3 9.33l6.22-.9z"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={filled ? color : 'none'}
      />
    </Svg>
  );
}

/** Close — a plain ×. */
export function CloseIcon({ size = 24, color }: { size?: number; color?: ColorValue }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 6l12 12M18 6L6 18"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** A cloud with a down arrow: "downloads first" (the card editor's photo picker). */
export function CloudDownloadIcon({ size = 24, color }: { size?: number; color?: ColorValue }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 17.5H6.5a4 4 0 0 1-.6-7.96A6 6 0 0 1 17.6 8.1 4.5 4.5 0 0 1 17.5 17.5H17"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M12 12v8m-3-3l3 3 3-3" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** An eye: look at what is hidden. Struck through when `off`: hide it. */
export function EyeIcon({ size = 24, color, off = false }: { size?: number; color?: ColorValue; off?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" stroke={color} strokeWidth={2} strokeLinejoin="round" />
      <Circle cx={12} cy={12} r={2.75} stroke={color} strokeWidth={2} />
      {off ? <Path d="M4.5 20 19.5 4" stroke={color} strokeWidth={2} strokeLinecap="round" /> : null}
    </Svg>
  );
}

/** Stop: a filled square. */
export function StopIcon({ size = 24, color }: { size?: number; color?: ColorValue }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M8 6.5h8A1.5 1.5 0 0 1 17.5 8v8a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 16V8A1.5 1.5 0 0 1 8 6.5Z" fill={color} />
    </Svg>
  );
}

/** One more to the count: a plus in a ring. */
export function CountIcon({ size = 24, color }: { size?: number; color?: ColorValue }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={2} />
      <Path d="M12 8v8M8 12h8" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

/**
 * An arrowhead. `forward` and `back` follow the page's direction (in Arabic
 * and Urdu forward points left); `down` and `up` are for a row that opens,
 * `left` and `right` for a muṣḥaf's pages, which turn one way in every language.
 *
 * These, and the marks below, were letters ("‹", "⋯", "✎") until they were
 * drawn: a letter grows with the reader's text and is cut by its button,
 * looks different on each phone, and does not turn round in Arabic.
 */
export function ChevronIcon({ size = 24, color, to = 'forward' }: IconProps & { to?: 'forward' | 'back' | 'down' | 'up' | 'left' | 'right' }) {
  const rtl = useLayoutRtl();
  const d =
    to === 'down' ? 'M5 9l7 7 7-7' : to === 'up' ? 'M5 15l7-7 7 7' : to === 'right' || (to === 'forward' && !rtl) || (to === 'back' && rtl) ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={d} fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Up to a line: "to the top of the list". */
export function ToTopIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M5 4h14M5 17l7-7 7 7" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** An arrow with a shaft, the way the page runs: "go on to…". */
export function ArrowIcon({ size = 24, color, to = 'forward' }: IconProps & { to?: 'forward' | 'back' }) {
  const rtl = useLayoutRtl();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={(to === 'forward') !== rtl ? 'M4 12h16M14 6l6 6-6 6' : 'M20 12H4M10 6l-6 6 6 6'}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Three dots: what else a page can do. */
export function MoreIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={5} cy={12} r={2} fill={color} />
      <Circle cx={12} cy={12} r={2} fill={color} />
      <Circle cx={19} cy={12} r={2} fill={color} />
    </Svg>
  );
}

/** Lines with a point before each: a list to choose from. */
export function ListIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {[6, 12, 18].map(y => (
        <G key={y}>
          <Circle cx={4.5} cy={y} r={1.5} fill={color} />
          <Path d={`M9 ${y}h11`} stroke={color} strokeWidth={2} strokeLinecap="round" />
        </G>
      ))}
    </Svg>
  );
}

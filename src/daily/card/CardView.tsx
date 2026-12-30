/**
 * A daily card at a given size (docs/daily-cards-plan.md §4, §12.6 step 4).
 *
 * The same component draws the preview and the export: every size inside
 * is a fraction of the card's width (`u`), so the two are one layout at two
 * sizes, and an export laid out at export pixels ÷ the pixel ratio captures
 * at exactly 1080×1920 and the like (step 9).
 *
 * ── THE ARABIC, WORD BY WORD ─────────────────────────────────────────
 *
 * Each word is its own Text in a wrapping row, so every word has a
 * rectangle (Phase G lights them as they are recited) and the line breaks
 * are the row's. The foundation spike (step 0) set the three rules:
 *  - the row aligns its words on the BASELINE: top-aligned, a word carrying
 *    a mark in another face sat 10–19 px off its neighbours;
 *  - each word carries its own trailing space (a face's measured space was
 *    0 in IndoPak);
 *  - the mark rides in the last word's own Text, and is the medallion the
 *    reader's own page draws (D41): the print's own, shaped by its face,
 *    where the page is set from the print's lines (IndoPak); `ayahMark()`
 *    everywhere else, Warsh and the other QPC faces included. Those faces
 *    do not shape U+06DD and a number into one medallion: the card preview
 *    of 2026-12-15 drew two half-medallions, cut at the bottom.
 * `direction: 'rtl'` is set on the Arabic container itself and the row is a
 * plain `row`, so the app's own direction (RTL for Arabic and Urdu) can
 * never mirror it. The translation's block sets its direction from the
 * edition the same way.
 *
 * ── WHAT IT DOES NOT DECIDE ──────────────────────────────────────────
 *
 * The tone, the inks and the shadow come in from `chooseTone` (§5); the
 * type sizes and the pages from the fitting (`useCardFit`). The card
 * reports where its text landed (`onBlocks`, as fractions of the card) and
 * how much room it used (`onMeasure`), which is what those work from.
 * A page of a paged tafsir is a card with no Arabic: `content.arabic` empty.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View, type ImageSourcePropType, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';

import { ownSideAlign } from '../../i18n/foreignText';
import { ayahMark, printedMarkText } from '../../quran/MushafUnicodePage';
import { easternNumerals } from '../../quran/pages';
import { SURAH_HEADER_FONT, surahHeaderGlyph } from '../../quran/surahHeaderGlyph';
import { FONTS } from '../../theme/typography';
import { GRAIN, INK, SCRIM_EDGE, STORY_SAFE, TYPE_FLOOR } from '../constants';
import type { GeneratedBackground } from '../generated';
import type { CardStyle } from '../types';
import { PAPER } from './paper';
import { START_TYPE, textRoom, type Line } from './fit';
import { GeneratedBackgroundView } from './GeneratedBackgroundView';
import { webTextLines } from './webTextLines';
import type { Box } from './readability';

const GRAIN_TILE = require('./grain.png');
/** How far the dim is drawn past each edge of the card, px at the export size. */
export const SCRIM_OVER = 8;

export type CardBackground =
  | { kind: 'generated'; bg: GeneratedBackground }
  | { kind: 'image'; source: ImageSourcePropType; scrim: string; framed?: boolean };

export type CardContent = {
  /** The surah, for its calligraphic name above an ayah card; absent for a hadith or a tafsir page. */
  surah?: number;
  /**
   * A hadith's heading, where an ayah has its surah's name: who reported
   * it, in the source's words ("Narrated by Muslim"). The same words then
   * leave the first credit line on the card, which keeps the grade; the
   * shared text has the line whole.
   */
  heading?: string;
  /** In the reader's numbering. `ayah: 0` draws no mark (a hadith's Arabic). Empty on a tafsir page. */
  arabic: { ayah: number; text: string }[];
  /** The muṣḥaf's own face, or null for the bundled Ḥafṣ face. */
  arabicFont: string | null;
  /**
   * Draw the face's own medallion (U+06DD and the number, shaped by the
   * face), as the reader's page does for a muṣḥaf set from its print's
   * lines (`render: 'unicode-lines'`, IndoPak). Otherwise `ayahMark()`.
   */
  faceMark?: boolean;
  translation?: { text: string; rtl: boolean } | null;
  tafsir?: { text: string; rtl: boolean } | null;
  credits: readonly string[];
};

/** Type sizes in px at the export size (`exportWidth`), from the fitting. */
export type CardType = {
  arabic: number;
  translation: number;
  tafsir: number;
  credits: number;
  /** Where the Arabic's lines end, from `lineBreaks`: the words (by index) after which a new line starts. Absent, it wraps as it falls. */
  breaks?: readonly number[];
  /** Set to stand inside the picture's own arch (`cardMargins`), the text having been fitted there. */
  framed?: boolean;
};

export type CardBlocks = { arabic: Box | null; translation: Box | null; tafsir: Box | null; credits: Box };

export type CardMeasure = { room: number; used: number; tafsirLines: Line[] | null; /** The Arabic words' widths and their row's, for `lineBreaks`. */ words?: number[]; row?: number };

export type CardViewProps = {
  /** Layout size in points. */
  width: number;
  height: number;
  /** The width the type sizes are given for (1080 for the portrait formats and square, 1920 for 16:9). */
  exportWidth: number;
  background: CardBackground;
  dim: number;
  /** Blur in px at the export size. */
  blur: number;
  /** 0 black … 1 white (§5). */
  tone: number;
  /** Each layer's ink as `chooseTone` gave it. */
  inks?: Partial<{ arabic: number; translation: number; tafsir: number; credits: number }>;
  shadow?: boolean;
  content: CardContent;
  type?: CardType;
  /**
   * Every text on the card, as fractions (`textBlock` of what `onBlocks`
   * reported, credits included): the scrim is shaped around it (§4.6).
   */
  block?: Box;
  onBlocks?: (blocks: CardBlocks) => void;
  /** For the fitting: the room the text has, how much it uses, and the tafsir's lines. */
  onMeasure?: (m: CardMeasure) => void;
  /** §4.6: Atmospheric (default), Paper, or Soft Glass. */
  style?: CardStyle;
  /** The geometric corner accent on Paper: only on Eid and Laylat al-Qadr, with seasonal touches on (§4.6). */
  accent?: boolean;
  /**
   * What to draw, for the video (§8, D36): the whole card (default); its
   * text alone on a transparent ground, the screen layer the encoder puts
   * over the drifting background; or one Arabic word alone, in `highlight`,
   * every other text transparent but laid out the same, so the word sits
   * exactly where the text layer has it.
   */
  layer?: 'card' | 'background' | 'text' | { word: number } | { upTo: number };
  /**
   * `layer: { upTo }`, for the video's trail: the Arabic words up to and
   * including that one, at `trailInk`, and nothing else — what has been
   * recited, to lie over the resting text.
   */
  trailInk?: number;
  /** A soft halo of the highlight's own colour round the lit word (`layer: { word }`). */
  glow?: boolean;
  /**
   * Keep the credits at the card's foot, whatever the text's length. On a
   * picture they follow the text, so a short card is one group in the
   * middle; in a video they must not move as one ayah's screen gives way
   * to the next.
   */
  creditsAtFoot?: boolean;
  /** Leave the grain out: a thumbnail a tenth the size has no use for a hundred tiles of it. */
  noGrain?: boolean;
  /** The highlighted word's ink, for `layer: { word }`. */
  highlight?: string;
  /** Each Arabic word: its ayah, its token within that ayah, and its rectangle on the card in layout points. */
  onWords?: (words: CardWord[]) => void;
};

export type CardWord = { ayah: number; token: number; x: number; y: number; w: number; h: number };

/** Between the text and its credits, px at the export size. */
const CREDITS_GAP = 56;

/** A hadith's words before its saying (who reported it): this much of the Arabic's size, and of its ink. */
const LEAD_IN = { size: 0.72, ink: 0.82 } as const;

/** One ayah to a line for at most this many ayat, of at most this many words in all. */
const AYAH_LINES_MAX = 4;
const AYAH_LINES_WORDS = 24;

const DEFAULT_BLOCK: Box = { x: 0.08, y: 0.08, w: 0.84, h: 0.86 };
/** The text's side margins, its top, and the band the credits sit in at the foot, as fractions of the card. */
const SIDE = 0.08;
const TOP = 0.08;
const FOOT = 0.04;

/**
 * The margins for a card of this shape: 9:16 keeps clear of the story apps'
 * own bars (STORY_SAFE).
 *
 * `framed`: on the niche the text stands inside the arch. At the ordinary
 * margins its first line lay over the gold, where the arch is still
 * closing, and in the wide shape every line ran past both its sides. The
 * figures are the picture's own: how wide the arch is at each height, in
 * the crop each shape shows of it.
 */
export function cardMargins(width: number, height: number, framed = false): { side: number; top: number; foot: number } {
  if (framed) {
    const tall = height / width;
    if (tall > 1.7) return { side: 0.17, top: 0.22, foot: STORY_SAFE.bottom };
    if (tall > 1.1) return { side: 0.17, top: 0.12, foot: 0.05 };
    if (tall > 0.9) return { side: 0.17, top: 0.08, foot: 0.05 };
    return { side: 0.31, top: 0.28, foot: 0.05 };
  }
  return height / width > 1.7 ? { side: STORY_SAFE.side, top: STORY_SAFE.top, foot: STORY_SAFE.bottom } : { side: SIDE, top: TOP, foot: FOOT };
}

/**
 * The grain, tiled by hand: `resizeMode="repeat"` drew a single tile on
 * Android (a lighter square in the corner, seen in the card preview of
 * 2026-12-15). The tile is GRAIN.tile px at the export size, so the grain
 * is the same on the preview and the export.
 */
function Grain({ width, height, tile }: { width: number; height: number; tile: number }) {
  const cols = Math.ceil(width / tile);
  const rows = Math.ceil(height / tile);
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push(<Image key={`${r}-${c}`} source={GRAIN_TILE} style={{ position: 'absolute', left: c * tile, top: r * tile, width: tile, height: tile }} />);
    }
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: GRAIN.opacity }]}>
      {cells}
    </View>
  );
}

/** Paper's seasonal corner accent: a small eight-pointed star in each corner, inside the frame. */
function CornerAccents({ width, size, color }: { width: number; size: number; color: string }) {
  const inset = 0.06 * width;
  const star = (cx: number, cy: number) => {
    const r = size / 2;
    const sq = (rot: number) =>
      [0, 1, 2, 3]
        .map(k => {
          const a = rot + (k * Math.PI) / 2;
          return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
        })
        .join(' ');
    return [sq(0), sq(Math.PI / 4)];
  };
  const c = inset + size / 2;
  const centres = [
    [c, c],
    [width - c, c],
  ];
  return (
    <Svg style={StyleSheet.absoluteFill}>
      {centres.flatMap(([x = 0, y = 0], i) =>
        star(x, y).map((pts, j) => <Polygon key={`${i}-${j}`} points={pts} fill="none" stroke={color} strokeWidth={Math.max(1, size / 40)} />),
      )}
    </Svg>
  );
}

const INKLESS = 'rgba(255,255,255,0.004)';

function grey(tone: number, ink: number): string {
  const v = Math.round(Math.max(0, Math.min(1, tone)) * 255);
  return `rgba(${v},${v},${v},${ink})`;
}

/** A token that is only Quranic annotation: a pause mark (ۖ ۗ ۚ ۛ ۜ ۘ ۙ), written apart from the word it follows. */
const MARK_ONLY = /^[\u0610-\u061A\u06D6-\u06ED]+$/;
const PAUSE = /[\u06D6-\u06DC]/;
/** A pause mark's size beside its word's. */
const PAUSE_SIZE = 0.75;
/** "word ۚ" → ["word", " ۚ"]: the word, and the pause mark `cardWords` joined to it; null for a word without one. */
function pauseOf(w: string): [string, string] | null {
  const at = w.lastIndexOf(' ');
  return at > 0 && MARK_ONLY.test(w.slice(at + 1)) ? [w.slice(0, at), w.slice(at)] : null;
}

/**
 * The text's words, each with its place among the whitespace tokens (the
 * count the video's timings use).
 *
 * A PAUSE MARK RIDES WITH ITS WORD. The muṣḥaf text writes it as a token of
 * its own — "سُبُلَنَا ۚ وَإِنَّ" — and it is a combining mark: alone in a Text it
 * has no letter to stand on and no width, so the box was a space wide and
 * the mark was clipped away. Every pause mark on every card was missing, a
 * double gap where it should be (Āyat al-Kursī, 29:69; Dec 2026). Joined to
 * the word before it, by the space the text has there, it is drawn as the
 * page draws it.
 */
export function cardWords(text: string): { w: string; token: number }[] {
  const out: { w: string; token: number }[] = [];
  text.trim().split(/\s+/).filter(Boolean).forEach((w, token) => {
    const before = out[out.length - 1];
    if (before && MARK_ONLY.test(w)) before.w = `${before.w} ${w}`;
    else out.push({ w, token });
  });
  return out;
}

/** The mark after an ayah: the one the reader's own page draws (D41). */
function markFor(ayah: number, faceMark: boolean): { text: string; fontFamily?: string } {
  if (faceMark) return { text: ` ${printedMarkText(`۝${easternNumerals(ayah)}`)}` };
  return ayahMark(ayah);
}

export type ArabicWord = { w: string; ayah: number; token: number; mark: number };

/**
 * The card's Arabic as it is set: its words in order, which of them must
 * end a line, and which may well. One account of it, for the card and for
 * the fitting that chooses the lines (`lineBreaks`).
 */
export function arabicLayout(content: Pick<CardContent, 'arabic'>): { words: ArabicWord[]; leadIn: number; must: boolean[]; stops: boolean[] } {
  const words = content.arabic.flatMap(a =>
    cardWords(a.text).map(({ w, token }, i, list) => ({ w, ayah: a.ayah, token, mark: i === list.length - 1 && a.ayah > 0 ? a.ayah : 0 })),
  );
  // A HADITH'S SAYING LEADS. Its Arabic opens with who reported it — "عن أبي
  // هريرة رضي الله عنه … قال:" — and the source marks the saying itself with
  // « ». What comes before the mark is set smaller and quieter, so the
  // Prophet's ﷺ words are the card's and not a clause at the end of a
  // sentence. No mark, no change: nothing is guessed.
  const sayingAt = content.arabic.length === 1 && content.arabic[0]?.ayah === 0 ? words.findIndex(x => x.w.includes('«')) : -1;
  const leadIn = sayingAt > 0 && sayingAt < words.length - 1 ? sayingAt : 0;
  // ONE AYAH TO A LINE, for a few short ayat (94:5–6 broke inside its second
  // ayah: "…يُسْرًا ۝ إِنَّ مَعَ / ٱلْعُسْرِ يُسْرًا"). Only for a short run: a long
  // passage is a paragraph, and a break after every ayah would cost it lines
  // it needs.
  const ayahLines = content.arabic.length >= 2 && content.arabic.length <= AYAH_LINES_MAX && words.length <= AYAH_LINES_WORDS && content.arabic.every(a => a.ayah > 0);
  const last = words.length - 1;
  // A line ends with an ayah (a few short ayat), and before a hadith's saying.
  const must = words.map((x, i) => (ayahLines && x.mark > 0 && i !== last) || (leadIn > 0 && i === leadIn - 1));
  // Where the sense pauses: an ayah's end, and a pause mark.
  const stops = words.map(x => x.mark > 0 || PAUSE.test(x.w));
  return { words, leadIn, must, stops };
}

type Area = { x: number; y: number; w: number; h: number };

/** A translation in Latin or Cyrillic letters is set in the platform's serif: it reads as a quotation, not as the app's own interface. Other scripts keep the system face, which has them. */
const SERIF = Platform.select({ ios: 'Georgia', default: 'serif' });
const takesSerif = (text: string) => /[A-Za-z\u00C0-\u024F\u0400-\u04FF]/.test(text.slice(0, 60)) && !/[\u0590-\u08FF]/.test(text.slice(0, 60));

/** The eight-pointed star between two short rules: the app's own motif, where a hairline was. */
function Ornament({ size, line, color }: { size: number; line: number; color: string }) {
  const rule = { width: line, height: Math.max(1, size * 0.07), backgroundColor: color };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <View style={rule} />
      <Svg width={size} height={size} viewBox="0 0 24 24" style={{ marginHorizontal: size * 0.45 }}>
        <Path d="M6 6 H18 V18 H6 Z" fill="none" stroke={color} strokeWidth={1.5} />
        <Path d="M6 6 H18 V18 H6 Z" fill="none" stroke={color} strokeWidth={1.5} transform="rotate(45, 12, 12)" />
      </Svg>
      <View style={rule} />
    </View>
  );
}

/** The app's mark beside its name: the arch and its star (`MihrabLogoIcon`, theme/icons.tsx). */
function Mark({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M5 22.5 L5 10.2 Q5 6.5 8.4 4.3 L12 1.5 L15.6 4.3 Q19 6.5 19 10.2 L19 22.5 Z M6.7 21.4 L6.7 10.5 Q6.7 7.4 9.6 5.6 L12 3.7 L14.4 5.6 Q17.3 7.4 17.3 10.5 L17.3 21.4 Z"
        fillRule="evenodd"
        fill={color}
      />
      <Path d="M9.5 11.2 H14.5 V16.2 H9.5 Z" fill={color} />
      <Path d="M9.5 11.2 H14.5 V16.2 H9.5 Z" fill={color} transform="rotate(45, 12, 13.7)" />
    </Svg>
  );
}

/** How long a card may go without saying where its text is before it is drawn again. Doubles each time. */
export const SILENT_MS = 600;
/** After this many the waits have passed a minute: something else is wrong. */
const MAX_REDRAWS = 6;

/**
 * The card, drawn again when its layout is never reported.
 *
 * Everything the editor does waits for the card's `onLayout`s: the fitting,
 * the tone, the export. On a Mac, in a wide window, a card mounted while the
 * page is still settling was drawn and never reported: React Native lost the
 * events, for every view in it at once, and does not send them again for a
 * layout that has not changed. The editor stood empty with Share greyed out
 * for as long as it was open (2026-12-26). A fresh mount is a fresh layout,
 * so a card that stays silent is mounted again.
 */
export function CardView(props: CardViewProps) {
  const listened = !!(props.onMeasure || props.onBlocks || props.onWords) && props.layer !== 'background';
  const [draws, setDraws] = useState(0);
  const heard = useRef(false);
  const onHeard = useCallback(() => {
    heard.current = true;
  }, []);
  useEffect(() => {
    if (!listened || heard.current || draws >= MAX_REDRAWS) return;
    const timer = setTimeout(() => {
      if (!heard.current) setDraws(draws + 1);
    }, SILENT_MS * 2 ** draws);
    return () => clearTimeout(timer);
  }, [draws, listened]);
  return <DrawnCard key={draws} {...props} onHeard={onHeard} />;
}

function DrawnCard(props: CardViewProps & { onHeard: () => void }) {
  const { width, height, exportWidth, background, dim, blur, tone, content, onBlocks, onMeasure, onHeard } = props;
  const type = props.type ?? START_TYPE;
  const style: CardStyle = props.style ?? 'atmospheric';
  const paperDark = tone >= 0.5;
  const block = props.block ?? DEFAULT_BLOCK;
  // An ink not worked out yet comes as undefined, and spread over these it
  // drew the text black on a dark picture.
  const inks = {
    arabic: props.inks?.arabic ?? INK.arabic,
    translation: props.inks?.translation ?? INK.translation,
    tafsir: props.inks?.tafsir ?? INK.tafsir,
    credits: props.inks?.credits ?? INK.credits,
  };
  const k = width / exportWidth; // export px → layout points
  const u = (px: number) => px * k;

  const layer = props.layer ?? 'card';
  // The ground (picture, scrim, panel, frame, grain): the card, or its
  // background alone for the video, whose text the encoder lays over it.
  const card = layer === 'card' || layer === 'background';
  const textToo = layer !== 'background';
  const onlyWord = typeof layer === 'object' && 'word' in layer ? layer.word : -1;
  const upTo = typeof layer === 'object' && 'upTo' in layer ? layer.upTo : -1;
  // In a word layer, or the trail's, every text keeps its place but not its ink.
  const inkless = onlyWord >= 0 || upTo >= 0;
  // NOT 'transparent'. On Android a Text whose colour is 0x00000000 is drawn
  // in the default colour, black: the trail's first pictures had every word
  // not yet recited, and the surah's name, in solid black (the word layer
  // always had them too, outside the word-sized picture it was cut to).
  // One part in 255 of white is a colour, and is not seen.
  const color = (ink: number) => (inkless ? INKLESS : grey(tone, ink));
  const shadow = props.shadow && !inkless
    ? { textShadowColor: tone > 0.5 ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.55)', textShadowRadius: u(10), textShadowOffset: { width: 0, height: 0 } }
    : null;

  // ── Where the text landed, and how much room it took ──────────────
  const at = useRef<{ column?: Area; inner?: Area; foot?: Area; lines?: Line[] | null }>({});
  const wordAt = useRef<{ row?: Area; words: (Area | undefined)[] }>({ words: [] });
  const wordCount = useRef(0);
  const tafsirText = useRef<React.ComponentRef<typeof Text>>(null);
  // The credits' room under the text: their lines, the wordmark, and the gap above them.
  const footRoom = useRef(0);
  footRoom.current = u(type.credits * 1.4) * (content.credits.length + 1) + u(CREDITS_GAP);
  const rects = useRef<Partial<Record<keyof CardBlocks, Area>>>({});
  const report = useCallback(() => {
    const { column, inner, foot, lines } = at.current;
    const r = rects.current;
    // One of its own views reported: the rest of that layout comes with it.
    if (column && inner) onHeard();
    if (onMeasure && column && inner && (!content.tafsir || lines !== undefined)) {
      // A word wider than its row does not fit, however short the card:
      // the larger type a short ayah is tried at (`growSteps`) must not run
      // a long word off the edge. So the words are waited for.
      const { row, words: ws } = wordAt.current;
      const n = wordCount.current;
      const wordsIn = n === 0 || (!!row && ws.length >= n && !ws.slice(0, n).some(w => !w));
      if (wordsIn) {
        const tooWide = n > 0 && ws.slice(0, n).some(w => w!.w > row!.w + 1);
        onMeasure({
          room: textRoom(column.h - footRoom.current, height),
          used: tooWide ? Infinity : inner.h,
          tafsirLines: lines ?? null,
          words: ws.slice(0, n).map(w => w!.w),
          row: row?.w,
        });
      }
    }
    if (!onBlocks || !column || !inner || !foot || !r.credits) return;
    if (content.arabic.length && !r.arabic) return;
    if (content.translation && !r.translation) return;
    if (content.tafsir && !r.tafsir) return;
    const frac = (ox: number, oy: number, b?: Area): Box | null =>
      b ? { x: (ox + b.x) / width, y: (oy + b.y) / height, w: b.w / width, h: b.h / height } : null;
    const ix = column.x + inner.x;
    const iy = column.y + inner.y;
    onBlocks({
      arabic: frac(ix, iy, r.arabic),
      translation: frac(ix, iy, r.translation),
      tafsir: frac(ix, iy, r.tafsir),
      credits: frac(column.x + foot.x, column.y + foot.y, r.credits)!,
    });
  }, [content.arabic.length, content.tafsir, content.translation, height, onBlocks, onHeard, onMeasure, width]);
  const rectOf = (e: LayoutChangeEvent): Area => {
    const { x, y, width: w, height: h } = e.nativeEvent.layout;
    return { x, y, w, h };
  };
  const place = (key: 'column' | 'inner' | 'foot') => (e: LayoutChangeEvent) => {
    at.current[key] = rectOf(e);
    report();
  };
  const measure = (key: keyof CardBlocks) => (e: LayoutChangeEvent) => {
    rects.current[key] = rectOf(e);
    report();
    if (key === 'arabic') reportWords();
  };

  const faceMark = content.faceMark === true && content.arabicFont != null;
  const arabicFamily = content.arabicFont ?? FONTS.arabicQuran;
  const arabicSize = u(type.arabic);
  // ROOM FOR THE INK. Each word is a Text of its own, and Android clips a
  // Text to its box: a line box twice the size still cut the tails of ن, ع
  // and م and the kasras under them flat, on every row (29:69, Dec 2026) —
  // the muṣḥaf faces draw below the descent they declare. So each word's box
  // is padded above and below, where the ink may go, and pulled back by the
  // same margin, so nothing moves: the rows, the fit and the block's height
  // are what they were.
  const inkRoom = arabicSize * 0.5;
  const { words: allWords, leadIn, must } = arabicLayout(content);
  // A pause mark stands high over its line (the face's own placing): the
  // rows are given room for it, or it reads as hanging from the row above.
  // Only while the type is at its start sizes or larger: a passage that has
  // had to shrink to fit needs its lines more than its marks need the air.
  const rowHeight = arabicSize * (type.arabic >= START_TYPE.arabic && allWords.some(x => /[\u06D6-\u06DC]/.test(x.w)) ? 2.3 : 2);
  // Where a new line starts: as the fitting chose (`lineBreaks`), or else only where one must.
  const breakAfter = (i: number) => (type.breaks ? type.breaks.includes(i) : must[i]);

  // Each word's rectangle: its place in the row, the row's in the Arabic
  // block, the block's in the column (§8: the video lights words there).
  wordCount.current = allWords.length;
  const reportWords = () => {
    if (onMeasure) report();
    const { column, inner } = at.current;
    const arabic = rects.current.arabic;
    const { row, words: ws } = wordAt.current;
    if (!props.onWords || !column || !inner || !arabic || !row) return;
    if (ws.length < allWords.length || ws.some(w => !w)) return;
    const ox = column.x + inner.x + arabic.x + row.x;
    const oy = column.y + inner.y + arabic.y + row.y;
    props.onWords(allWords.map((x, i) => ({ ayah: x.ayah, token: x.token, x: ox + ws[i]!.x, y: oy + ws[i]!.y, w: ws[i]!.w, h: ws[i]!.h })));
  };

  // The column ends above the credits: their lines, the wordmark, and a gap.
  const m = cardMargins(width, height, type.framed);
  const sourceSize = Math.max(TYPE_FLOOR.credits, Math.round(type.credits * 0.85));
  // What the card draws of the credits: the heading's words are not said twice.
  const creditLines = content.credits
    .map((line, i) => (i === 0 && content.heading && content.arabic.length && line.startsWith(content.heading) ? line.slice(content.heading.length).replace(/^\s*·\s*/, '') : line))
    .filter(Boolean);
  const scrimColor = background.kind === 'generated' ? background.bg.scrim : background.scrim;
  // Words too long for the picture's arch lie across its gold: the picture is
  // put further back there, so that the edge does not run through the letters.
  const across = background.kind === 'image' && background.framed && !type.framed && tone >= 0.5;
  const veil = across ? 0.6 + 0.4 * dim : dim;
  const cx = block.x + block.w / 2;
  const cy = block.y + block.h / 2;
  // The scrim is an ellipse in the block's own proportions: at full strength
  // over the block (the ellipse through its corners), easing to the card's
  // farthest corner (§4.6). A circle round a tall block reached the card's
  // sides at nearly full strength and dimmed the whole picture; the picture
  // beside and beyond the text is now left more of its own light. Behind
  // the text it is what §5 measures, unchanged.
  const ax = Math.max(1, (block.w / 2) * width * Math.SQRT2);
  const ay = Math.max(1, (block.h / 2) * height * Math.SQRT2);
  const reach = Math.max(
    1,
    ...[
      [cx * width, cy * height],
      [(1 - cx) * width, cy * height],
      [cx * width, (1 - cy) * height],
      [(1 - cx) * width, (1 - cy) * height],
    ].map(([dx = 0, dy = 0]) => Math.hypot(dx / ax, dy / ay)),
  );
  const inner = 1 / reach;

  // The picture, at the card's size, placed at (x, y): the whole card, or
  // the Soft Glass panel's window onto it.
  const drawBackground = (x: number, y: number, blurPx: number) =>
    background.kind === 'generated' ? (
      <View style={{ position: 'absolute', left: x, top: y, width, height }}>
        <GeneratedBackgroundView bg={background.bg} width={width} height={height} />
      </View>
    ) : (
      <Image source={background.source} style={{ position: 'absolute', left: x, top: y, width, height }} blurRadius={blurPx > 0 ? u(blurPx) : 0} resizeMode="cover" />
    );
  // The Soft Glass panel: the text block and a margin round it, kept inside
  // the card (in 16:9 the credits sit near the foot, and the panel ran off
  // the edge in the first preview). The text is inside the column, which is
  // inside these bounds, so the panel still covers all of it.
  const pad = 0.03 * Math.min(width, height);
  const edge = 0.02 * Math.min(width, height);
  const px0 = Math.max(edge, block.x * width - pad);
  const py0 = Math.max(edge, block.y * height - pad);
  const px1 = Math.min(width - edge, (block.x + block.w) * width + pad);
  const py1 = Math.min(height - edge, (block.y + block.h) * height + pad);
  const panel = { x: px0, y: py0, w: px1 - px0, h: py1 - py0 };

  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: card ? '#000' : 'transparent' }} collapsable={false}>
      {!card ? null : style === 'paper' ? (
        // Paper: no photo; the ground is parchment under dark text and
        // obsidian under light (the tone slider's side picks it, §4.6).
        <View style={[StyleSheet.absoluteFill, { backgroundColor: paperDark ? PAPER.obsidian : PAPER.parchment }]} />
      ) : (
        drawBackground(0, 0, style === 'glass' ? 0 : blur)
      )}
      {card && style === 'atmospheric' && veil > 0 ? (
        // Drawn a little past every edge (the card clips it). At exactly
        // the card's size, the scaled preview rounded the drawing a pixel
        // short of the picture under it, and the picture showed undimmed
        // down the right-hand edge (2026-12-16).
        <Svg width={width + 2 * SCRIM_OVER} height={height + 2 * SCRIM_OVER} style={{ position: 'absolute', left: -SCRIM_OVER, top: -SCRIM_OVER }}>
          <Defs>
            <RadialGradient id="scrim" cx={cx * width + SCRIM_OVER} cy={cy * height + SCRIM_OVER} rx={ax * reach} ry={ay * reach} fx={cx * width + SCRIM_OVER} fy={cy * height + SCRIM_OVER} gradientUnits="userSpaceOnUse">
              <Stop offset={0} stopColor={scrimColor} stopOpacity={veil} />
              <Stop offset={inner} stopColor={scrimColor} stopOpacity={veil} />
              <Stop offset={1} stopColor={scrimColor} stopOpacity={veil * SCRIM_EDGE} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={width + 2 * SCRIM_OVER} height={height + 2 * SCRIM_OVER} fill="url(#scrim)" />
        </Svg>
      ) : null}
      {card && style === 'glass' ? (
        // Soft Glass: the picture stays sharp; behind the text, a frosted
        // panel: the same picture, blurred (the blur slider) under a veil
        // of its own dark hue (the dim slider). The panel covers every text,
        // credits included, so §5 measures it as the dim at full strength.
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: panel.x,
            top: panel.y,
            width: panel.w,
            height: panel.h,
            borderRadius: u(36),
            overflow: 'hidden',
            borderWidth: Math.max(1, u(2)),
            borderColor: tone > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)',
          }}
        >
          {drawBackground(-panel.x, -panel.y, Math.max(blur, 12))}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: scrimColor, opacity: dim }]} />
        </View>
      ) : null}
      {card && style === 'paper' ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {[0.035, 0.047].map(f => (
            <View
              key={f}
              style={{ position: 'absolute', left: f * width, right: f * width, top: f * width, bottom: f * width, borderWidth: Math.max(1, u(2)), borderColor: color(0.32) }}
            />
          ))}
          {props.accent ? <CornerAccents width={width} size={u(64)} color={color(0.32)} /> : null}
        </View>
      ) : null}
      {card && !props.noGrain ? <Grain width={width} height={height} tile={u(GRAIN.tile)} /> : null}

      {textToo ? (
      <>
      <View
        // THE TEXT AND ITS CREDITS ARE ONE GROUP, centred. The credits sat at
        // the card's foot whatever the text's length, and under a short ayah
        // that left them alone at the bottom with a band of nothing between.
        // They follow the text now, a set gap below it. A long text fills
        // the column and they are where they were. In a video they stay at
        // the foot (`creditsAtFoot`): the text is centred in what is left.
        style={{ position: 'absolute', left: m.side * width, right: m.side * width, top: m.top * height, bottom: m.foot * height, justifyContent: 'center' }}
        onLayout={e => {
          place('column')(e);
          reportWords();
        }}
      >
        <View
          style={props.creditsAtFoot ? { marginTop: 'auto', marginBottom: 'auto' } : null}
          onLayout={e => {
            place('inner')(e);
            reportWords();
          }}
        >
          {content.arabic.length ? (
            <View onLayout={measure('arabic')}>
              {content.surah ? (
                <Text
                  style={{ fontFamily: SURAH_HEADER_FONT, fontSize: u(type.arabic * 0.9), lineHeight: u(type.arabic * 1.3), color: color(INK.surahName), textAlign: 'center', ...shadow }}
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                >
                  {surahHeaderGlyph(content.surah)}
                </Text>
              ) : content.arabic[0]?.ayah === 0 ? (
                // A hadith has no surah's name over it: who reported it stands there, over the star.
                <View style={{ marginBottom: u(20) }}>
                  {content.heading ? (
                    <Text
                      style={{ fontSize: u(type.credits * 1.15), lineHeight: u(type.credits * 1.7), marginBottom: u(10), color: color(INK.surahName), textAlign: 'center', letterSpacing: u(1.5), fontFamily: takesSerif(content.heading) ? SERIF : undefined, ...shadow }}
                    >
                      {content.heading}
                    </Text>
                  ) : null}
                  <Ornament size={u(32)} line={u(72)} color={color(0.5)} />
                </View>
              ) : null}
              <View
                style={[
                  { direction: 'rtl', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'center' },
                ]}
                onLayout={
                  props.onWords || onMeasure
                    ? e => {
                        wordAt.current.row = rectOf(e);
                        reportWords();
                      }
                    : undefined
                }
              >
                {allWords.map((x, i) => {
                  const last = i === allWords.length - 1;
                  const m = x.mark ? markFor(x.mark, faceMark) : null;
                  const lead = i < leadIn;
                  const lit = i === onlyWord;
                  const ink = lit
                    ? props.highlight ?? grey(tone, 1)
                    : upTo >= 0 && i <= upTo
                      ? grey(tone, (props.trailInk ?? 1) * (lead ? LEAD_IN.ink : 1))
                      : color(lead ? inks.arabic * LEAD_IN.ink : inks.arabic);
                  // The halo: the word's own colour, soft, so it looks lit and not recoloured.
                  const halo = lit && props.glow && props.highlight ? { textShadowColor: props.highlight, textShadowRadius: arabicSize * 0.28, textShadowOffset: { width: 0, height: 0 } } : null;
                  return (
                    <React.Fragment key={i}>
                    <Text
                      onLayout={
                        props.onWords || onMeasure
                          ? e => {
                              // The word's own rectangle, without the room for its ink:
                              // the video lights a word clipped to this, and the room
                              // reaches into the rows above and below.
                              const r = rectOf(e);
                              wordAt.current.words[i] = { ...r, y: r.y + inkRoom, h: Math.max(0, r.h - 2 * inkRoom) };
                              reportWords();
                            }
                          : undefined
                      }
                      style={{ fontFamily: arabicFamily, fontSize: lead ? arabicSize * LEAD_IN.size : arabicSize, lineHeight: rowHeight, paddingVertical: inkRoom, marginVertical: -inkRoom, color: ink, writingDirection: 'rtl', ...shadow, ...halo }}
                    >
                      {pauseOf(x.w) ? (
                        <>
                          {pauseOf(x.w)![0]}
                          {/* The pause mark at three quarters: the face sets it high, and at full size it reached the row above. */}
                          <Text style={{ fontSize: (lead ? arabicSize * LEAD_IN.size : arabicSize) * PAUSE_SIZE }}>{pauseOf(x.w)![1]}</Text>
                        </>
                      ) : (
                        x.w
                      )}
                      {m ? <Text style={m.fontFamily ? { fontFamily: m.fontFamily } : null}>{m.text}</Text> : null}
                      {last ? '' : ' '}
                    </Text>
                    {!last && breakAfter(i) ? <View style={{ width: '100%', height: 0 }} /> : null}
                    </React.Fragment>
                  );
                })}
              </View>
            </View>
          ) : null}

          {content.translation ? (
            <View onLayout={measure('translation')} style={{ marginTop: content.arabic.length ? u(36) : 0, direction: content.translation.rtl ? 'rtl' : 'ltr' }}>
              {content.arabic.length ? (
                <View style={{ marginBottom: u(18) }}>
                  <Ornament size={u(30)} line={u(60)} color={color(0.5)} />
                </View>
              ) : null}
              <Text
                style={{
                  fontSize: u(type.translation),
                  lineHeight: u(type.translation * 1.45),
                  fontFamily: takesSerif(content.translation.text) ? SERIF : undefined,
                  color: color(inks.translation),
                  textAlign: 'center',
                  writingDirection: content.translation.rtl ? 'rtl' : 'ltr',
                  ...shadow,
                }}
              >
                {content.translation.text}
              </Text>
            </View>
          ) : null}

          {content.tafsir ? (
            <View
              onLayout={e => {
                if (Platform.OS === 'web') at.current.lines = webTextLines(tafsirText.current, u(type.tafsir * 1.5));
                measure('tafsir')(e);
              }}
              style={{ marginTop: content.arabic.length || content.translation ? u(24) : 0, direction: content.tafsir.rtl ? 'rtl' : 'ltr' }}>
              <Text
                ref={tafsirText}
                onTextLayout={e => {
                  at.current.lines = e.nativeEvent.lines.map(l => ({ text: l.text, height: l.height }));
                  report();
                }}
                style={{
                  fontSize: u(type.tafsir),
                  lineHeight: u(type.tafsir * 1.5),
                  color: color(inks.tafsir),
                  // Its block runs the text's own way, so the two always agree.
                  textAlign: ownSideAlign(content.tafsir.rtl, content.tafsir.rtl),
                  writingDirection: content.tafsir.rtl ? 'rtl' : 'ltr',
                  ...shadow,
                }}
              >
                {content.tafsir.text}
              </Text>
            </View>
          ) : null}
        </View>

      {/* The credits: one quiet block under the text (§3). The fitting keeps their room (`footRoom`), so a long text never pushes them off. */}
      <View style={{ marginTop: u(CREDITS_GAP) }} onLayout={place('foot')}>
        <View onLayout={measure('credits')}>
          {creditLines.map((line, i) => (
            <Text
              key={i}
              // The first line is where it is from; the rest are its sources' own
              // lines, which must be there and need not be as loud.
              style={{ fontSize: u(i === 0 ? type.credits : sourceSize), lineHeight: u((i === 0 ? type.credits : sourceSize) * 1.4), color: color(inks.credits), textAlign: 'center', fontVariant: ['tabular-nums'], ...shadow }}
            >
              {line}
            </Text>
          ))}
          {/* The mark and the name, in that order in every language: it is the app's own. */}
          <View style={{ direction: 'ltr', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: u(10) }}>
            <Mark size={u(type.credits * 1.25)} color={color(INK.wordmark)} />
            <Text style={{ fontSize: u(type.credits), marginLeft: u(8), color: color(INK.wordmark), letterSpacing: u(2) }}>Mihrab</Text>{/* rtl-safe: the wordmark is LTR */}
          </View>
        </View>
      </View>
      </View>
      </>
      ) : null}
    </View>
  );
}

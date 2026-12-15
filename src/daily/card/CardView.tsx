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
 * type sizes from the fitting (step 5). The card reports where its text
 * landed (`onBlocks`, as fractions of the card), which is what both of
 * those measure against.
 */
import React, { useCallback, useRef } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { ayahMark, printedMarkText } from '../../quran/MushafUnicodePage';
import { easternNumerals } from '../../quran/pages';
import {
  SURAH_HEADER_FONT,
  surahHeaderGlyph,
} from '../../quran/surahHeaderGlyph';
import { FONTS } from '../../theme/typography';
import { GRAIN, INK, SCRIM_EDGE, TYPE_FLOOR } from '../constants';
import type { GeneratedBackground } from '../generated';
import { GeneratedBackgroundView } from './GeneratedBackgroundView';
import type { Box } from './readability';

const GRAIN_TILE = require('./grain.png');

export type CardBackground =
  | { kind: 'generated'; bg: GeneratedBackground }
  | { kind: 'image'; source: ImageSourcePropType; scrim: string };

export type CardContent = {
  /** The surah, for its calligraphic name above an ayah card; absent for a hadith. */
  surah?: number;
  /** In the reader's numbering. `ayah: 0` draws no mark (a hadith's Arabic). */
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
};

export type CardBlocks = {
  arabic: Box;
  translation: Box | null;
  tafsir: Box | null;
  credits: Box;
};

export type CardViewProps = {
  /** Layout size in points. */
  width: number;
  height: number;
  /** The width the type sizes are given for (1080 for the portrait formats, 1920 for 16:9). */
  exportWidth: number;
  background: CardBackground;
  dim: number;
  /** Blur in px at the export size. */
  blur: number;
  /** 0 black … 1 white (§5). */
  tone: number;
  /** Each layer's ink as `chooseTone` gave it. */
  inks?: Partial<{
    arabic: number;
    translation: number;
    tafsir: number;
    credits: number;
  }>;
  shadow?: boolean;
  content: CardContent;
  type?: CardType;
  /**
   * Every text on the card, as fractions (`textBlock` of what `onBlocks`
   * reported, credits included): the scrim is shaped around it (§4.6).
   */
  block?: Box;
  onBlocks?: (blocks: CardBlocks) => void;
};

const DEFAULT_TYPE: CardType = {
  arabic: 64,
  translation: 32,
  tafsir: 28,
  credits: TYPE_FLOOR.credits + 2,
};
const DEFAULT_BLOCK: Box = { x: 0.08, y: 0.08, w: 0.84, h: 0.86 };
/** The text's side margins, and the band the credits sit in at the foot, as fractions of the card. */
const SIDE = 0.08;
const TOP = 0.08;
const FOOT = 0.04;

/**
 * The grain, tiled by hand: `resizeMode="repeat"` drew a single tile on
 * Android (a lighter square in the corner, seen in the card preview of
 * 2026-12-15). The tile is GRAIN.tile px at the export size, so the grain
 * is the same on the preview and the export.
 */
function Grain({
  width,
  height,
  tile,
}: {
  width: number;
  height: number;
  tile: number;
}) {
  const cols = Math.ceil(width / tile);
  const rows = Math.ceil(height / tile);
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push(
        <Image
          key={`${r}-${c}`}
          source={GRAIN_TILE}
          style={{
            position: 'absolute',
            left: c * tile,
            top: r * tile,
            width: tile,
            height: tile,
          }}
        />,
      );
    }
  }
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { opacity: GRAIN.opacity }]}
    >
      {cells}
    </View>
  );
}

function grey(tone: number, ink: number): string {
  const v = Math.round(Math.max(0, Math.min(1, tone)) * 255);
  return `rgba(${v},${v},${v},${ink})`;
}

function words(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

/** The mark after an ayah: the one the reader's own page draws (D41). */
function markFor(
  ayah: number,
  faceMark: boolean,
): { text: string; fontFamily?: string } {
  if (faceMark)
    return { text: ` ${printedMarkText(`۝${easternNumerals(ayah)}`)}` };
  return ayahMark(ayah);
}

export function CardView(props: CardViewProps) {
  const { width, height, exportWidth, background, dim, blur, tone, content } =
    props;
  const type = props.type ?? DEFAULT_TYPE;
  const block = props.block ?? DEFAULT_BLOCK;
  const inks = {
    arabic: INK.arabic,
    translation: INK.translation,
    tafsir: INK.tafsir,
    credits: INK.credits,
    ...props.inks,
  };
  const k = width / exportWidth; // export px → layout points
  const u = (px: number) => px * k;

  const color = (ink: number) => grey(tone, ink);
  const shadow = props.shadow
    ? {
        textShadowColor:
          tone > 0.5 ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.55)',
        textShadowRadius: u(10),
        textShadowOffset: { width: 0, height: 0 },
      }
    : null;

  // ── Where the text landed, as fractions of the card ─────────────────
  const column = useRef<{ x: number; y: number } | null>(null);
  const foot = useRef<{ x: number; y: number } | null>(null);
  const rects = useRef<
    Partial<
      Record<keyof CardBlocks, { x: number; y: number; w: number; h: number }>
    >
  >({});
  const report = useCallback(() => {
    const col = column.current;
    const ft = foot.current;
    const r = rects.current;
    if (!col || !ft || !r.arabic || !r.credits || !props.onBlocks) return;
    if (content.translation && !r.translation) return;
    if (content.tafsir && !r.tafsir) return;
    const frac = (
      o: { x: number; y: number },
      b?: { x: number; y: number; w: number; h: number },
    ): Box | null =>
      b
        ? {
            x: (o.x + b.x) / width,
            y: (o.y + b.y) / height,
            w: b.w / width,
            h: b.h / height,
          }
        : null;
    props.onBlocks({
      arabic: frac(col, r.arabic)!,
      translation: frac(col, r.translation),
      tafsir: frac(col, r.tafsir),
      credits: frac(ft, r.credits)!,
    });
  }, [content.tafsir, content.translation, height, props, width]);
  const measure = (key: keyof CardBlocks) => (e: LayoutChangeEvent) => {
    const { x, y, width: w, height: h } = e.nativeEvent.layout;
    rects.current[key] = { x, y, w, h };
    report();
  };

  const faceMark = content.faceMark === true && content.arabicFont != null;
  const arabicFamily = content.arabicFont ?? FONTS.arabicQuran;
  const arabicSize = u(type.arabic);
  const allWords = content.arabic.flatMap(a =>
    words(a.text).map((w, i, list) => ({
      w,
      mark: i === list.length - 1 && a.ayah > 0 ? a.ayah : 0,
    })),
  );

  // The column ends above the credits: their lines, the wordmark, and a gap.
  const footHeight =
    FOOT * height +
    u(type.credits * 1.4) * (content.credits.length + 1) +
    u(56);
  const scrimColor =
    background.kind === 'generated' ? background.bg.scrim : background.scrim;
  const cx = block.x + block.w / 2;
  const cy = block.y + block.h / 2;
  // The radius reaches the farthest corner; the full-strength stop circumscribes the block (§4.6).
  const far = Math.max(
    Math.hypot(cx * width, cy * height),
    Math.hypot((1 - cx) * width, cy * height),
    Math.hypot(cx * width, (1 - cy) * height),
    Math.hypot((1 - cx) * width, (1 - cy) * height),
  );
  const inner = Math.min(
    1,
    Math.hypot((block.w / 2) * width, (block.h / 2) * height) / far,
  );

  return (
    <View
      style={{ width, height, overflow: 'hidden', backgroundColor: '#000' }}
      collapsable={false}
    >
      {background.kind === 'generated' ? (
        <GeneratedBackgroundView
          bg={background.bg}
          width={width}
          height={height}
        />
      ) : (
        <Image
          source={background.source}
          style={{ position: 'absolute', width, height }}
          blurRadius={blur > 0 ? u(blur) : 0}
          resizeMode="cover"
        />
      )}
      {dim > 0 ? (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient
              id="scrim"
              cx={cx * width}
              cy={cy * height}
              rx={far}
              ry={far}
              fx={cx * width}
              fy={cy * height}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset={0} stopColor={scrimColor} stopOpacity={dim} />
              <Stop offset={inner} stopColor={scrimColor} stopOpacity={dim} />
              <Stop
                offset={1}
                stopColor={scrimColor}
                stopOpacity={dim * SCRIM_EDGE}
              />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={height} fill="url(#scrim)" />
        </Svg>
      ) : null}
      <Grain width={width} height={height} tile={u(GRAIN.tile)} />

      <View
        style={{
          position: 'absolute',
          left: SIDE * width,
          right: SIDE * width,
          top: TOP * height,
          bottom: footHeight,
          justifyContent: 'center',
        }}
        onLayout={e => {
          column.current = {
            x: e.nativeEvent.layout.x,
            y: e.nativeEvent.layout.y,
          };
          report();
        }}
      >
        <View onLayout={measure('arabic')}>
          {content.surah ? (
            <Text
              style={{
                fontFamily: SURAH_HEADER_FONT,
                fontSize: u(type.arabic * 0.9),
                lineHeight: u(type.arabic * 1.3),
                color: color(INK.surahName),
                textAlign: 'center',
                ...shadow,
              }}
              accessibilityElementsHidden
              importantForAccessibility="no"
            >
              {surahHeaderGlyph(content.surah)}
            </Text>
          ) : null}
          <View
            style={{
              direction: 'rtl',
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'baseline',
              justifyContent: 'center',
            }}
          >
            {allWords.map((x, i) => {
              const last = i === allWords.length - 1;
              const m = x.mark ? markFor(x.mark, faceMark) : null;
              return (
                <Text
                  key={i}
                  style={{
                    fontFamily: arabicFamily,
                    fontSize: arabicSize,
                    lineHeight: arabicSize * 2,
                    color: color(inks.arabic),
                    writingDirection: 'rtl',
                    ...shadow,
                  }}
                >
                  {x.w}
                  {m ? (
                    <Text
                      style={m.fontFamily ? { fontFamily: m.fontFamily } : null}
                    >
                      {m.text}
                    </Text>
                  ) : null}
                  {last ? '' : ' '}
                </Text>
              );
            })}
          </View>
        </View>

        {content.translation ? (
          <View
            onLayout={measure('translation')}
            style={{
              marginTop: u(36),
              direction: content.translation.rtl ? 'rtl' : 'ltr',
            }}
          >
            <View
              style={{
                alignSelf: 'center',
                width: u(48),
                height: Math.max(1, u(2)),
                backgroundColor: color(0.35),
                marginBottom: u(28),
              }}
            />
            <Text
              style={{
                fontSize: u(type.translation),
                lineHeight: u(type.translation * 1.45),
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
            onLayout={measure('tafsir')}
            style={{
              marginTop: u(24),
              direction: content.tafsir.rtl ? 'rtl' : 'ltr',
            }}
          >
            <Text
              style={{
                fontSize: u(type.tafsir),
                lineHeight: u(type.tafsir * 1.5),
                color: color(inks.tafsir),
                textAlign: content.tafsir.rtl ? 'right' : 'left',
                writingDirection: content.tafsir.rtl ? 'rtl' : 'ltr',
                ...shadow,
              }}
            >
              {content.tafsir.text}
            </Text>
          </View>
        ) : null}
      </View>

      {/* The credits: one quiet block at the foot (§3), outside the column so a long text never pushes them off. */}
      <View
        style={{
          position: 'absolute',
          left: SIDE * width,
          right: SIDE * width,
          bottom: FOOT * height,
        }}
        onLayout={e => {
          foot.current = {
            x: e.nativeEvent.layout.x,
            y: e.nativeEvent.layout.y,
          };
          report();
        }}
      >
        <View onLayout={measure('credits')}>
          {content.credits.map((line, i) => (
            <Text
              key={i}
              style={{
                fontSize: u(type.credits),
                lineHeight: u(type.credits * 1.4),
                color: color(inks.credits),
                textAlign: 'center',
                fontVariant: ['tabular-nums'],
                ...shadow,
              }}
            >
              {line}
            </Text>
          ))}
          <Text
            style={{
              fontSize: u(type.credits),
              marginTop: u(10),
              color: color(INK.wordmark),
              textAlign: 'center',
              letterSpacing: u(2),
            }}
          >
            Mihrab
          </Text>
        </View>
      </View>
    </View>
  );
}

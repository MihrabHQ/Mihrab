/**
 * A page set as text on the lines of its printed muṣḥaf.
 */
import React from 'react';
import { type WarshTajweedWord } from './tajweed/warshTajweed';
import { Text, View } from 'react-native';
import { FONTS } from '../theme/typography';
import { gapMetrics } from './mushafLayout';
import { type AllocatedLine } from './mushafPrintedLines';
import { NO_AYAH_END_INK, type AyahEndInk, type AyahTint } from './ayahMarks';
import { type PrintedTypeMetrics, type RiwayahId } from './riwayat';
import { BasmalahRow, SurahBandRow } from './mushafOrnaments';
import { drawableWord } from './maddaWajibFallback';
import type { AyahRef } from './MushafTextPage';
import { NBSP, ayahMark, printedMarkText } from './mushafAyahMark';
import {
  MIN_PRINTED_SIZE,
  PRINTED_ROWS_PER_PAGE,
  PLATE_LINE_SLACK,
  openDammatanForFace,
  GAP_AS_SPACER,
  MEASURE_BY_LAYOUT,
  fitPrintedLine,
  PRINTED_CENTRE_BELOW,
  PRINTED_LINE_HEIGHT_EM,
  PRINTED_TYPICAL_LINE_EM,
  MAX_PRINTED_LEADING,
} from './mushafUnicodeFit';
import {
  type MushafUnicodePageProps,
  type WarshTajweedLookup,
  NO_TAJWEED,
  pageIsColoured,
  WordRuns,
  styles,
} from './mushafUnicodeWords';

/**
 * Every line of a page with its gaps SHUT, in ems of the size it was
 * drawn at — the one property of a line that no layout decision changes.
 *
 * It used to hold the drawn width at the nominal gap, and `natural` was
 * recovered by taking `WORD_SPACE_EM` back off it. That is only true of a
 * line that was measured on a frame drawn at the nominal gap, which is
 * true of the first frame after a MOUNT and of nothing else: turning to
 * another page reuses the component, `useState` does not re-run its
 * initialiser, and the new page's first frame is laid out with the
 * PREVIOUS page's measurements still in state — so its gaps are whatever
 * that page's lines wanted, and the width that comes back is measured at
 * those. Subtracting the nominal gap from it then puts `natural` out by
 * the difference, and the page settles justified to the wrong width. On
 * Shuʿbah page 6 reached from another riwayah, five of the fifteen lines
 * stopped 130 to 220 px short of the margin and stayed there.
 *
 * Storing the line with its gaps taken out — at whatever gap it was
 * actually drawn at — is the same number from any frame, so the
 * measurement can no longer be read in the wrong context.
 */
const PRINTED_LINE_CACHE = new Map<string, number[]>();

/**
 * How much wider than the measure a line's box is made.
 *
 * Wide enough that no line can reach the end of it, because a line that
 * reaches the end of its box WRAPS, and a wrapped line's remainder is
 * drawn where the row has no height for it — invisibly. Losing the end of
 * an ayah is the one fault this renderer may never produce, and this is
 * what makes that unreachable rather than merely unlikely.
 */
const PRINTED_BOX_SLACK = 2.5;

/**
 * Amiri Quran's vertical metrics, in ems — what the platform lays a row
 * out with (hhea, and the typo metrics say the same). The face reaches
 * high: the stacked marks over the name of Allah go to 1.78 em on most
 * pages, which is why the ascent is where it is.
 */
const AMIRI_ASCENT_EM = 1.815;

const AMIRI_DESCENT_EM = 0.634;

/** The hair the tight fit keeps between the edge ink and the clip, dp. */
const PRINTED_BREATH = 2;

/** How far a printed page's edge rows' ink reaches, in ems — `printedEdgeInk`. */
export type PrintedEdgeInk = { above: number | null; below: number | null };

type PrintedEdgeTable = Record<string, Record<string, [number | null, number | null]>>;

let printedEdgeTable: PrintedEdgeTable | null = null;

/**
 * What this page's first row reaches up to and its last row down to, in
 * the face the page is set in — measured by shaping every ayah the edge
 * rows carry (`scripts/mushaf/measure_unicode_edge_ink.py`). In Amiri the
 * Warsh table serves Qālūn, as the line table does; in the muṣḥafs' own
 * KFGQPC faces (`ownFace`) each has its own, keyed `<id>@qpc`, because the
 * faces differ. Null when the edge row is a band or a basmalah, or the
 * page is not in the table — which leaves the loose fit, never a clip.
 */
export function printedEdgeInk(
  riwayah: RiwayahId,
  page: number,
  ownFace = false,
): PrintedEdgeInk | null {
  if (printedEdgeTable == null) {
    printedEdgeTable = require('./data/unicodeEdgeInk.json') as PrintedEdgeTable;
  }
  const key = ownFace ? `${riwayah}@qpc` : riwayah === 'qalun' ? 'warsh' : riwayah;
  const entry = printedEdgeTable[key]?.[String(page)];
  if (!entry) return null;
  return { above: entry[0], below: entry[1] };
}

/**
 * The rows' height, and where they sit in the box.
 *
 * Loose (no `edge`): rows of `height / count`, capped at the leading the
 * type can take, centred by what is left (`margin`). What was above the
 * first row's ink is then the face's ascent past the ink, and half of
 * whatever leading the row has — a void the reader called wasted, on
 * every page, above the first line and below the last.
 *
 * Tight: the first row is pulled up by exactly that blank, and the last
 * down by its own, so the ink starts a hair inside the box and ends a
 * hair inside it; the rows get the room. Where the row is SHORTER than
 * the face's box (it is, by 0.4 em, at the printed leading) the platforms
 * place the deficit differently — Android halves it, iOS takes it off one
 * side — so the room is taken as the smaller of the two, and the shift is
 * never negative: the row's own view clips its ink anyway, and a reserve
 * for ink that is not drawn is just the void back.
 */
export function fitPrintedRows(
  fontSize: number,
  height: number,
  count: number,
  edge: PrintedEdgeInk | null,
  lineHeightEm: number = PRINTED_LINE_HEIGHT_EM,
  ascentEm: number = AMIRI_ASCENT_EM,
  descentEm: number = AMIRI_DESCENT_EM,
): {
  rowHeight: number;
  margin: number;
  shiftTop: number;
  shiftBottom: number;
} {
  // The cap is on the space between the lines as the page shows it, so it
  // is taken from the taller of this face's leading and Amiri's. The
  // KFGQPC faces need less (1.85 em, against Amiri's 2.05), and capping
  // them at 1.3 times their own left a band of empty paper above and below
  // a full-screen page that Amiri's filled.
  const cap = fontSize * Math.max(lineHeightEm, PRINTED_LINE_HEIGHT_EM) * MAX_PRINTED_LEADING;
  const loose = (rowHeight: number) => ({
    rowHeight,
    margin: Math.max(0, (height - rowHeight * count) / 2),
    shiftTop: 0,
    shiftBottom: 0,
  });
  if (!edge || count < 1 || !(fontSize > 0)) {
    return loose(Math.min(height / count, cap));
  }
  const box = (ascentEm + descentEm) * fontSize;
  const room = (rowHeight: number, metric: number) => {
    const leading = rowHeight - box;
    // Positive leading is split evenly everywhere; a deficit is assumed
    // to come off this side in full.
    return metric * fontSize + (leading >= 0 ? leading / 2 : leading);
  };
  // What is blank past the ink, less the hair kept between ink and clip.
  const shifts = (rowHeight: number) => ({
    top:
      edge.above != null
        ? Math.max(
            0,
            room(rowHeight, ascentEm) - edge.above * fontSize - PRINTED_BREATH,
          )
        : 0,
    bottom:
      edge.below != null
        ? Math.max(
            0,
            room(rowHeight, descentEm) - edge.below * fontSize - PRINTED_BREATH,
          )
        : 0,
  });
  // The shift depends on the row height it is taken out of, and the row
  // height on the shift: a fixed point, settled in a few passes.
  let rowHeight = height / count;
  let s = shifts(rowHeight);
  for (let pass = 0; pass < 4; pass++) {
    rowHeight = (height + s.top + s.bottom) / count;
    s = shifts(rowHeight);
  }
  if (rowHeight > cap) return loose(cap);
  if (s.top === 0 && s.bottom === 0) return loose(Math.min(height / count, cap));
  return { rowHeight, margin: 0, shiftTop: s.top, shiftBottom: s.bottom };
}

export function PrintedPageBody({
  pageKey,
  rows,
  width,
  height,
  fontFamily,
  metrics = { typicalLineEm: PRINTED_TYPICAL_LINE_EM, lineHeightEm: PRINTED_LINE_HEIGHT_EM },
  colors,
  tint,
  endInk = NO_AYAH_END_INK,
  onAyahPress,
  onAyahLongPress,
  tajweed = NO_TAJWEED,
  darkPage = false,
  edge = null,
  headless = false,
}: {
  /** Identifies the page whose measured line widths are cached. */
  pageKey: string;
  rows: AllocatedLine[];
  width: number;
  height: number;
  fontFamily: string;
  /** The edition's type metrics — see `PrintedTypeMetrics`. */
  metrics?: PrintedTypeMetrics;
  colors: MushafUnicodePageProps['colors'];
  tint: AyahTint;
  endInk?: AyahEndInk;
  onAyahPress?: (ref: AyahRef) => void;
  onAyahLongPress?: (ref: AyahRef) => void;
  /** The Warsh tajwīd runs per āyah, or none. */
  tajweed?: WarshTajweedLookup;
  darkPage?: boolean;
  /** How far this page's edge rows' ink reaches — the tight fit; null for the loose. */
  edge?: PrintedEdgeInk | null;
  /** The first row's band is drawn elsewhere — see `MushafUnicodePageProps`. */
  headless?: boolean;
}) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — PRINTED_LINE_CACHE (written to, src/quran/MushafUnicodePage.tsx)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const measure = width;
  // How many of each āyah's words the rows above have drawn — the render
  // walks the rows in order, so this is the word's index in the page's run.
  const seen = React.useRef(new Map<string, number>()).current;
  /**
   * Which word of its āyah each word on this page is. An āyah that began
   * on the page before has its first words there, so the page's run of it
   * is found in the whole āyah by its text — never assumed to start at
   * the first word.
   */
  const wordStart = React.useMemo(() => {
    const onPage = new Map<string, string[]>();
    for (const row of rows) {
      for (const part of row.ayahs) {
        const k = `${part.surah}:${part.ayah}`;
        const list = onPage.get(k) ?? [];
        list.push(...part.text.split(/\s+/).filter(Boolean));
        onPage.set(k, list);
      }
    }
    const start = new Map<string, number>();
    for (const [k, here] of onPage) {
      const [su = NaN, ay = NaN] = k.split(':').map(Number);
      const all = tajweed(su, ay);
      if (!all) continue;
      for (let o = 0; o + here.length <= all.length; o++) {
        if (here.every((t, i) => all[o + i]?.text === t)) {
          start.set(k, o);
          break;
        }
      }
    }
    return start;
  }, [rows, tajweed]);

  // Coloured lines are measured apart from plain ones: they are the same
  // width only as long as the joiners hold, and a width measured on one
  // must never justify the other.
  //
  // And a page is coloured when its words ARE, not when the colours are
  // switched on (#159). The switch is on from the first frame, but a
  // surah's rule data arrives a moment later, and until it does every word
  // is drawn plain. Keyed on the switch, the lines were measured plain,
  // that measurement was kept, and when the colours came in a line drawn in
  // runs was justified to its plain width — Warsh page 295's second line
  // came out 27 dp wider than the page and lost the end of أَمْرِكُمْ off the
  // edge. Until every ayah on the page has its runs, it is a plain page.
  const coloured = pageIsColoured(tajweed, rows);
  const fitKey = `${pageKey}:${fontFamily}:${Math.round(width)}${coloured ? ':t' : ''}`;
  const [ems, setEms] = React.useState<number[] | null>(
    () => PRINTED_LINE_CACHE.get(fitKey) ?? null,
  );
  // And on every page after the first, because the initialiser above runs
  // once and this component is reused from page to page. Without this the
  // new page's first frame is drawn to the old page's line widths, which
  // is a visible flash of a wrongly justified page even now that the
  // measurement it takes there is no longer wrong.
  const [shown, setShown] = React.useState(fitKey);
  if (shown !== fitKey) {
    setShown(fitKey);
    setEms(PRINTED_LINE_CACHE.get(fitKey) ?? null);
  }
  const pending = React.useRef<{ key: string; seen: Map<number, number> }>({
    key: fitKey,
    seen: new Map(),
  });
  if (pending.current.key !== fitKey) {
    pending.current = { key: fitKey, seen: new Map() };
  }

  const textRows = React.useMemo(
    () => rows.map((r, i) => (r.empty ? -1 : i)).filter(i => i >= 0),
    [rows],
  );

  /**
   * The size to draw at — ONE size, for every page of the muṣḥaf.
   *
   * A printed muṣḥaf does not change its type from page to page. The line
   * grid fixes the size and the setter fits words to lines at that size;
   * a page whose lines carry fewer letters comes out with more air on
   * them, not with bigger letters on them.
   *
   * This used to derive the size from the page's own measured lines — the
   * size at which THIS page's median line needed no scaling. Every page
   * therefore chose independently, and since the cap allowed anything up
   * to `rowHeight / 1.5`, a sparse page could be set 37% larger than a
   * dense one. Page 5 next to page 3 is what that looks like, and it
   * reads as a different book.
   *
   * All 602 pages of the table have exactly fifteen rows, so `rowHeight`
   * is already the same on every one of them. Taking the size from the
   * row height and nothing else therefore makes the type the same on
   * every one of them too — by construction, with nothing to converge and
   * nothing to cache. What a page's own words decide is its `scaleX`
   * below, which is a few per cent of width, not a third of a size.
   *
   * `PRINTED_LINE_HEIGHT_EM` is where that one ratio lives, and it is the
   * leading the marks need; the old cap bought width by clipping the very
   * diacritics the Warsh orthography leans on.
   *
   * The measure has the same vote as the row, and for the same reason —
   * see `PRINTED_TYPICAL_LINE_EM`. Whichever is tighter decides.
   *
   * ── AND THE LEFTOVER HEIGHT GOES INTO THE LEADING ──────────────────
   *
   * A box taller than the page's proportions — full screen is one — leaves
   * height the type cannot use, because using it would make the lines
   * wider than the measure. Banking it as margin above and below is a
   * void at each end of the page, which is not what the extra room is
   * for. It goes into the ROWS instead: the same fifteen lines, set
   * further apart.
   *
   * This is the answer the Hafs pages already give. `MushafReader`'s
   * `MAX_VERTICAL_STRETCH` stretches the printed page into the same free
   * space rather than letterboxing it, and caps the stretch at 1.25
   * because past that the calligraphy reads as drawn out. Nothing is drawn
   * out here — the letters keep their size and only the space between the
   * lines opens — so the cap can be a little looser, and full screen on a
   * phone wants about 1.23 of it.
   */
  /**
   * The framed plates are set larger than the book.
   *
   * Pages 1 and 2 carry eight short lines inside a frame, and every print
   * sets them in bigger type than the fifteen-line pages that follow. The
   * book's typical line is the wrong measure for them: at that size their
   * lines reach a third of the way across and the gaps do the rest, which
   * is what the IndoPak plates looked like. So a page with fewer rows than
   * the book's standard is sized from its OWN widest line once that has
   * been measured — with a hair of room — and from the book's line until
   * then. The Ḥafṣ plates are enlarged by the same reasoning.
   */
  const plate = rows.length < PRINTED_ROWS_PER_PAGE;
  const widestEm = plate && ems ? Math.max(0, ...ems) : 0;
  const lineEm = widestEm > 0 ? widestEm * PLATE_LINE_SLACK : metrics.typicalLineEm;
  // An opening plate has the first row's band in its arch: a row fewer here.
  const skipsFirst = headless && rows[0]?.empty === true && !rows[0].basmalah;
  const rowCount = rows.length - (skipsFirst ? 1 : 0);
  const fontSize = Math.max(
    MIN_PRINTED_SIZE,
    Math.min(height / rowCount / metrics.lineHeightEm, measure / lineEm),
  );
  const fit = fitPrintedRows(
    fontSize,
    height,
    rowCount,
    edge,
    metrics.lineHeightEm,
    metrics.ascentEm,
    metrics.descentEm,
  );
  const { rowHeight, margin } = fit;

  const onLineLayout = React.useCallback(
    (index: number, drawn: number, spaceEm: number, gaps: number) => {
      if (PRINTED_LINE_CACHE.has(fitKey) || drawn <= 0 || fontSize <= 0) return;
      // The gap this frame was drawn at, taken back off — see
      // `PRINTED_LINE_CACHE`. `drawn` is a layout width, so the scale is
      // not in it; the gaps are.
      const natural = Math.max(0, drawn / fontSize - spaceEm * gaps);
      pending.current.seen.set(index, natural);
      if (pending.current.seen.size < textRows.length) return;
      const out = rows.map((_, i) => pending.current.seen.get(i) ?? 0);
      PRINTED_LINE_CACHE.set(fitKey, out);
      setEms(out);
    },
    [fitKey, fontSize, rows, textRows.length],
  );

  const ornaments = React.useMemo(() => {
    const out: Array<{ kind: 'band' | 'basmalah'; surah: number } | null> =
      rows.map(() => null);
    let i = 0;
    while (i < rows.length) {
      if (!rows[i]?.empty) {
        i += 1;
        continue;
      }
      let j = i;
      while (rows[j]?.empty) j += 1;
      const opens = rows[j]?.ayahs[0];
      if (opens && opens.ayah === 1) {
        out[i] = { kind: 'band', surah: opens.surah };
        if (j - i > 1 && opens.surah !== 1 && opens.surah !== 9) {
          out[i + 1] = { kind: 'basmalah', surah: opens.surah };
        }
      }
      i = j;
    }
    return out;
  }, [rows]);

  /** The measure, in ems of the size every page is set at. */
  const targetEm = fontSize > 0 ? measure / fontSize : 0;

  seen.clear();
  return (
    // The rows are as tall as the type needs, so a box taller than the
    // page's own proportions gives it a margin rather than stretching it.
    <View style={{ width, height, paddingTop: margin }}>
      {/* The tight fit's negative margins — see `fitPrintedRows`. */}
      <View style={{ marginTop: -fit.shiftTop, marginBottom: -fit.shiftBottom }}>
      {rows.map((row, index) => {
        if (skipsFirst && index === 0) return null;
        if (row.empty) {
          // The print's own basmalah, in the page's own face: centred,
          // never justified, as every edition sets it.
          if (row.basmalah) {
            return (
              <View key={`m${index}`} style={{ height: rowHeight, width, justifyContent: 'center' }}>
                <Text
                  allowFontScaling={false}
                  style={[
                    styles.body,
                    {
                      fontFamily,
                      fontSize,
                      lineHeight: rowHeight,
                      color: colors.text,
                      textAlign: 'center',
                    },
                  ]}
                >
                  {row.basmalah}
                </Text>
              </View>
            );
          }
          const ornament =
            row.band != null ? { kind: 'band' as const, surah: row.band } : ornaments[index];
          if (ornament?.kind === 'band') {
            return (
              <SurahBandRow
                key={`b${index}`}
                surah={ornament.surah}
                width={width}
                rowHeight={rowHeight}
                colors={colors}
              />
            );
          }
          if (ornament?.kind === 'basmalah') {
            return (
              <BasmalahRow
                key={`m${index}`}
                width={width}
                rowHeight={rowHeight}
                fontSize={fontSize}
                colors={colors}
              />
            );
          }
          return <View key={`e${index}`} style={{ height: rowHeight }} />;
        }

        const tokens: Array<{
          text: string;
          ref: AyahRef;
          mark: number | null;
          /** The print's own medallion text, drawn in the page's face. */
          markText: string | null;
          /** The background this ayah is marked with, or null. */
          lit: string | null;
          /** The medallion's ink when a reading marker sits here, or null. */
          ink: string | null;
          /** The word's tajwīd runs (Warsh, colours on), or null. */
          tajweed: WarshTajweedWord | null;
        }> = [];
        for (const part of row.ayahs) {
          // A run of no words is a medallion alone — an ayah that ended
          // exactly at the line before — and still draws its mark.
          const words = part.text ? part.text.split(/\s+/).filter(Boolean) : [''];
          const lit = tint(part.surah, part.ayah);
          const ink = part.ends ? endInk(part.surah, part.ayah) : null;
          const k = `${part.surah}:${part.ayah}`;
          const coloured = tajweed(part.surah, part.ayah);
          const first = wordStart.get(k);
          words.forEach((word, wi) => {
            const n = seen.get(k) ?? 0;
            if (word) seen.set(k, n + 1);
            const w = word && coloured && first != null ? coloured[first + n] : undefined;
            tokens.push({
              text: word,
              ref: { surah: part.surah, ayah: part.ayah },
              mark: part.ends && wi === words.length - 1 ? part.ayah : null,
              markText: part.ends && wi === words.length - 1 ? (part.mark ?? null) : null,
              lit,
              ink,
              tajweed: w && w.text === word ? w : null,
            });
          });
        }

        /**
         * Exactly the measure — see `fitPrintedLine`.
         *
         * `natural` is this line's own width with its gaps shut, divided
         * by the size it was drawn at, so it is a property of the line and
         * of no layout decision. Until it is known the line is drawn at
         * the nominal gap and simply measured — one frame, once per page
         * and box.
         */
        const gaps = Math.max(0, tokens.length - 1);
        const natural = ems?.[index] ?? 0;
        // What the print gives THIS row. A full line on all but the rows
        // a surah ends on, which stop where the surah does.
        const rowEm = targetEm * row.share;
        const { spaceEm, scaleX, drawnEm } = fitPrintedLine(
          natural,
          gaps,
          rowEm,
          row.closes === true,
        );

        /**
         * The line that cannot be filled honestly is centred, not dragged.
         *
         * About one line in ninety is short even with the gaps at the top
         * of their band and the letters at the top of theirs — the closing
         * pages, where a row of the print carries three or four words and
         * is held out to the margin with kashida we cannot draw. Pulling
         * those to the margin anyway means a gap the width of a word
         * between every pair of words. Centring what is there instead is
         * the fidelity rules' own answer for a line that cannot reach the
         * measure honestly, and it reads as a short line rather than a
         * broken one.
         */
        const indent =
          drawnEm > 0 && targetEm - drawnEm > targetEm * PRINTED_CENTRE_BELOW
            ? ((targetEm - drawnEm) / 2) * fontSize
            : 0;
        // Always the bundled face at a size derived from its own advance —
        // never the platform's fallback, whose width differs between iOS
        // and Android and cost the Hafs pages the last word of all fifteen
        // lines of page 49.
        const gapStyle = {
          fontFamily: FONTS.arabicQuran,
          ...gapMetrics(spaceEm, fontSize),
        };

        return (
          <View key={`l${index}`} style={{ height: rowHeight, width }}>
            {/* Far wider than any line can need, so the platform never has
                the option of breaking one. The line inside is as wide as
                its own words, anchored to the right, which is where an
                Arabic line begins. */}
            <View
              pointerEvents="box-none"
              style={[
                styles.printedBox,
                { width: measure * PRINTED_BOX_SLACK, height: rowHeight, right: indent },
              ]}
            >
            <Text
              allowFontScaling={false}
              /**
               * The line's own width — two ways, because the platforms
               * differ in what they offer and in what they survive.
               *
               * iOS and Android report each laid-out line's width in
               * `onTextLayout`, and the line is drawn in a box far wider than
               * it can need, so it can never break. The web never sends that
               * event, so there the text is shrink-wrapped to its words and
               * its `onLayout` width is read instead. Not on iOS: a box
               * shrink-wrapped by Yoga comes back a hair narrower than
               * TextKit needs to draw it, the last word wraps (the IndoPak
               * pages came out with every other row on two lines), and with
               * the gap spacers in the line TextKit never finished laying it
               * out — the app hung and grew until it was killed.
               */
              onLayout={
                MEASURE_BY_LAYOUT
                  ? e => onLineLayout(index, e.nativeEvent.layout.width, spaceEm, gaps)
                  : undefined
              }
              onTextLayout={
                MEASURE_BY_LAYOUT
                  ? undefined
                  : e =>
                      onLineLayout(
                        index,
                        e.nativeEvent.lines.reduce((m, l) => Math.max(m, l.width), 0),
                        spaceEm,
                        gaps,
                      )
              }
              style={[
                styles.body,
                styles.printedLine,
                !MEASURE_BY_LAYOUT && { width: measure * PRINTED_BOX_SLACK },
                {
                  height: rowHeight,
                  lineHeight: rowHeight,
                  fontFamily,
                  fontSize,
                  color: colors.text,
                  // Scaled about the right edge, so the text lands on the
                  // margin.
                  transform: [{ scaleX }],
                },
              ]}
            >
              {tokens.map((token, i) => (
                <Text
                  key={`${token.ref.surah}:${token.ref.ayah}:${i}`}
                  onPress={onAyahPress ? () => onAyahPress(token.ref) : undefined}
                  onLongPress={
                    onAyahLongPress ? () => onAyahLongPress(token.ref) : undefined
                  }
                  style={
                    token.lit ? { backgroundColor: token.lit } : undefined
                  }
                >
                  {token.tajweed ? (
                    <WordRuns word={token.tajweed} darkPage={darkPage} />
                  ) : (
                    // The madda wājib, on text engines older than it — see
                    // `maddaWajibFallback.ts`. The text itself is untouched.
                    openDammatanForFace(drawableWord(token.text), fontFamily)
                  )}
                  {token.markText != null ? (
                    // The print's medallion, in the page's own face: the
                    // face carries the number and the stop sign on it,
                    // which the app's medallion cannot. Colour only, so
                    // the shaper keeps it in one run — see `ayahMarkText`.
                    <Text style={{ color: token.ink ?? colors.accent }}>
                      {NBSP}
                      {printedMarkText(token.markText)}
                    </Text>
                  ) : token.mark != null ? (
                    <Text
                      style={{
                        color: token.ink ?? colors.accent,
                        fontFamily: ayahMark(token.mark).fontFamily,
                      }}
                    >
                      {ayahMark(token.mark).text}
                    </Text>
                  ) : null}
                  {i < tokens.length - 1 ? (
                    GAP_AS_SPACER ? (
                      <View style={{ width: spaceEm * fontSize, height: 1 }} />
                    ) : (
                      <Text style={gapStyle}>{NBSP}</Text>
                    )
                  ) : null}
                </Text>
              ))}
            </Text>
            </View>
          </View>
        );
      })}
      </View>
    </View>
  );
}

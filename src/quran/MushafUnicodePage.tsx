/**
 * A muṣḥaf page drawn from Unicode text — the second renderer.
 *
 * ── WHY THERE ARE TWO ─────────────────────────────────────────────────
 *
 * `MushafTextPage` is a GLYPH pipeline: 604 per-page fonts, private-use
 * codepoints, and a hand-justified line table (`mushafLayoutV2.json`). It
 * reproduces the Madinah print line for line, and every one of its
 * codepoints is meaningful only against that page's own font. It is not
 * text; it is a picture of text made of characters.
 *
 * A second riwayah cannot use any of it. What QUL publishes for Warsh is
 * the mirror image — real Unicode text, one font, `page_number` per ayah
 * and NO line assignment — so there is no adapter that makes it fit. See
 * `docs/design/riwayat-plan.md` §2.
 *
 * So this renderer draws the ayahs a page holds as ordinary text and lets
 * the platform break the lines. The trade, stated plainly because someone
 * who has memorised a physical muṣḥaf will notice: **page boundaries are
 * exact, line breaks are not.** What it buys is exact text, in the right
 * script, on the right page, with nothing to download.
 *
 * ── HOW A PAGE IS SIZED ───────────────────────────────────────────────
 *
 * The glyph page knows its font size from the print's own measure. This
 * one has no measure to work from: the same ayahs set larger simply take
 * more lines. So the page is FITTED — sized so its content fills the box
 * it was given and no more — by predicting a size, measuring what the
 * platform actually laid out, and correcting.
 *
 * Two things keep that from being a visible loop:
 *
 *   • the fitted size is cached per page and box, so a page is fitted
 *     once and every later visit is instant; and
 *   • each measurement calibrates the advance estimate the prediction
 *     uses (`calibratedAdvanceEm`), so after the first page or two the
 *     first guess is already right and no correction pass happens at all.
 *
 * The page is drawn while it converges rather than hidden until it has.
 * A page that reflows once on its first appearance is a smaller fault
 * than a page that stays blank because a measurement never arrived.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadWarshSurah, warshAyahWords, warshSurahIfLoaded, type WarshTajweedWord } from './tajweed/warshTajweed';
import { useQuranPrefs } from './quranState';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import { FONTS } from '../theme/typography';
import { isFramedPage } from './mushafLayout';

import { loadRiwayahText, useRiwayahAvailability } from './riwayahData';
import { printedPageFor } from './mushafPrintedLines';
import { NO_AYAH_END_INK, NO_AYAH_TINT, type AyahTint } from './ayahMarks';
import { riwayahById, riwayahFontFamily, riwayahPrintedMetrics, type RiwayahId } from './riwayat';
import { BasmalahRow, SurahBandRow } from './mushafOrnaments';
import { ayahMark } from './mushafAyahMark';
import {
  UNICODE_LINE_HEIGHT_EM,
  BAND_ROWS,
  BASMALAH_ROWS,
  MAX_FIT_PASSES,
  FIT_FLOOR,
  PRINTED_LINE_HEIGHT_EM,
  PRINTED_TYPICAL_LINE_EM,
  learnAdvance,
  FIT_CACHE,
  unicodePageBlocks,
  pageExtent,
  predictFontSize,
  fontBounds,
  impliedAdvanceEm,
} from './mushafUnicodeFit';
import {
  type MushafUnicodePageProps,
  TEXT_ALIGN,
  type WarshTajweedLookup,
  NO_TAJWEED,
  WordRuns,
  styles,
} from './mushafUnicodeWords';
import { printedEdgeInk, PrintedPageBody } from './MushafPrintedPage';

export { printedEdgeInk, fitPrintedRows, type PrintedEdgeInk } from './MushafPrintedPage';

export { NO_TAJWEED, pageIsColoured, type MushafUnicodePageProps, type WarshTajweedLookup } from './mushafUnicodeWords';

export {
  UNICODE_LINE_HEIGHT_EM,
  openDammatanForFace,
  fitPrintedLine,
  advancingLength,
  opensWithBasmalah,
  unicodePageBlocks,
  pageExtent,
  predictFontSize,
  fontBounds,
  type FittedLine,
  type UnicodePageBlock,
  type PageExtent,
} from './mushafUnicodeFit';

export { ayahMarkText, MEDALLION_FONT, ayahMark, printedMarkText } from './mushafAyahMark';


/**
 * Is this ink light — i.e. is the page it is written on dark? The colours
 * come in two palettes, a light page's and a dark one's, and the page
 * hands over only its inks.
 */
function inkIsLight(ink: string): boolean {
  const m = /^#?([0-9a-f]{6})/i.exec(ink.trim());
  if (!m) return false;
  const n = parseInt(m[1] ?? '', 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 140;
}

/**
 * The Warsh tajwīd colours for the āyāt on a page — see
 * `tajweed/warshTajweed.ts`. Off unless the reader asked for the colours
 * and this is the Warsh muṣḥaf; the surah files load on first use and the
 * page redraws in colour when they arrive.
 */
function useWarshTajweed(riwayah: RiwayahId, surahs: readonly number[]): WarshTajweedLookup {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — loadRiwayahText() (textCache)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const prefs = useQuranPrefs();
  const on = prefs.tajweedColours && riwayah === 'warsh';
  const [, setLoaded] = useState(0);
  const key = surahs.join(',');
  useEffect(() => {
    if (!on) return undefined;
    let live = true;
    const missing = surahs.filter(s => warshSurahIfLoaded(s) === undefined);
    if (missing.length === 0) return undefined;
    void Promise.all(missing.map(loadWarshSurah)).then(() => {
      if (live) setLoaded(n => n + 1);
    });
    return () => {
      live = false;
    };
    // `key` is `surahs`, by value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, key]);
  const table = on ? loadRiwayahText(riwayah) : null;
  const memo = useRef(new Map<string, WarshTajweedWord[] | null>());
  if (!on || !table) return NO_TAJWEED;
  return (surah, ayah) => {
    const k = `${surah}:${ayah}`;
    if (memo.current.has(k)) return memo.current.get(k)!;
    const data = warshSurahIfLoaded(surah);
    const text = table[k];
    if (!data || !text) return null; // not loaded yet: do not cache the miss
    const words = warshAyahWords(data, ayah, text);
    memo.current.set(k, words);
    return words;
  };
}

function MushafUnicodePage({
  page,
  riwayah,
  width,
  height,
  colors,
  selected,
  playing,
  tint,
  endInk = NO_AYAH_END_INK,
  onAyahPress,
  onAyahLongPress,
  tight = false,
  headless = false,
}: MushafUnicodePageProps) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — riwayahFontFamily() (fontCache); riwayahPrintedMetrics() (fontCache); FIT_CACHE (written to, src/quran/MushafUnicodePage.tsx)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  // The dataset can arrive AFTER the page has mounted — Tilawah's preview
  // opens on a page before the table is read from disk — and the blocks
  // are memoised, so without this the page stayed empty until its number
  // changed. The version is a dependency and nothing else.
  const dataVersion = useRiwayahAvailability();
  const blocks = useMemo(
    () => unicodePageBlocks(page, riwayah),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [page, riwayah, dataVersion],
  );
  const extent = useMemo(() => pageExtent(blocks), [blocks]);
  const definition = riwayahById(riwayah);
  const pageSurahs = useMemo(() => {
    const out: number[] = [];
    for (const b of blocks) {
      if (b.kind !== 'text') continue;
      for (const a of b.ayahs) if (!out.includes(a.surah)) out.push(a.surah);
    }
    return out;
  }, [blocks]);
  const tajweed = useWarshTajweed(riwayah, pageSurahs);
  // Null while a downloaded face is not yet registered: the page waits
  // (below), because the fallback face cannot shape this text and a line
  // measured in it would justify the wrong line.
  //
  // The tajwīd colours keep the page in Amiri. They cut words into runs,
  // and Android shapes each run apart; Amiri holds its joins across the
  // cut with a zero-width joiner, but the KFGQPC faces choose each
  // letter's form from the letter AFTER it (هـ before د is not هـ before
  // nothing), which no joiner carries — so in their own face the coloured
  // words came apart into stretched pieces and the lines overran the page.
  // An optional face only: a muṣḥaf whose face is required has no colours.
  const ownFamily = riwayahFontFamily(definition);
  const coloured = tajweed !== NO_TAJWEED;
  const fontFamily =
    coloured && ownFamily != null && !definition.fontDownloaded ? FONTS.arabicQuran : ownFamily;
  // The face's own metrics when the page is set in it; the fallback's
  // otherwise — the same page is sized differently in the two.
  const metrics = (fontFamily === ownFamily ? riwayahPrintedMetrics(definition) : definition.printed) ?? {
    typicalLineEm: PRINTED_TYPICAL_LINE_EM,
    lineHeightEm: PRINTED_LINE_HEIGHT_EM,
  };
  const darkPage = inkIsLight(colors.text);

  /**
   * The print's own lines, when this riwayah has a table for them.
   *
   * Preferred over reflowing whenever it exists: the lines are the thing
   * a reader who has memorised from this muṣḥaf actually knows.
   */
  const printed = useMemo(() => {
    const table = loadRiwayahText(riwayah);
    if (!table) return null;
    return printedPageFor(riwayah, page, (s, a) => table[`${s}:${a}`] ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, riwayah, dataVersion]);

  // A page is fitted to a box, so the box is part of its identity. Rounded
  // to whole dp: the measured viewport is a float, and a sub-pixel wobble
  // in it would otherwise throw away a fit that was already correct.
  const fitKey = `${riwayah}:${page}:${Math.round(width)}x${Math.round(height)}${headless ? ':h' : ''}`;
  const [key, setKey] = useState(fitKey);
  const [fontSize, setFontSize] = useState(
    () => FIT_CACHE.get(fitKey) ?? predictFontSize(extent, width, height),
  );
  const passes = useRef(0);
  const settled = useRef(FIT_CACHE.has(fitKey));

  // Adjusting state while rendering, deliberately: turning to a page whose
  // fit is already known must draw it at that size on the FIRST frame. An
  // effect would draw one frame at the previous page's size first, and on
  // a pager that frame is the page turn itself.
  if (key !== fitKey) {
    const cached = FIT_CACHE.get(fitKey);
    setKey(fitKey);
    passes.current = 0;
    settled.current = cached != null;
    setFontSize(cached ?? predictFontSize(extent, width, height));
  }

  const onContentLayout = useCallback(
    (e: LayoutChangeEvent) => {
      if (settled.current) return;
      const measured = e.nativeEvent.layout.height;
      if (measured <= 0 || height <= 0) return;

      // Every measurement teaches the estimate something, whether or not
      // this page needs another pass — which is why the second page a
      // reader opens usually needs none.
      const advance = impliedAdvanceEm(extent, width, fontSize, measured);
      if (advance != null) {
        learnAdvance(advance);
      }

      const settle = (value: number) => {
        settled.current = true;
        FIT_CACHE.set(fitKey, value);
        if (value !== fontSize) setFontSize(value);
      };

      const fits = measured <= height;
      if (fits && measured >= height * FIT_FLOOR) {
        settle(fontSize);
        return;
      }

      passes.current += 1;
      const { min, max } = fontBounds(width);
      const next = Math.min(
        max,
        Math.max(min, fontSize * Math.sqrt(height / measured)),
      );
      // Out of passes, or the bounds will not let the size move. Keep what
      // fits: a page that still overflows scrolls in its column, and one
      // that underfills is simply a short page, which the print has too.
      if (passes.current >= MAX_FIT_PASSES || next === fontSize) {
        settle(fits ? fontSize : Math.min(fontSize, next));
        return;
      }
      setFontSize(next);
    },
    [extent, fitKey, fontSize, height, width],
  );

  const lineHeight = fontSize * UNICODE_LINE_HEIGHT_EM;
  // One lookup for both bodies. Without a tint the page keeps the old
  // behaviour — the selected or playing ayah in the neutral wash.
  const fallback = selected ?? playing ?? null;
  const tintOf: AyahTint = tint
    ? tint
    : fallback
      ? (surah, ayah) =>
          surah === fallback.surah && ayah === fallback.ayah
            ? colors.selection
            : null
      : NO_AYAH_TINT;

  if (blocks.length === 0 || fontFamily == null) return null;

  if (printed) {
    return (
      <PrintedPageBody
        pageKey={`${riwayah}:${page}`}
        rows={printed}
        width={width}
        height={height}
        fontFamily={fontFamily}
        metrics={metrics}
        colors={colors}
        tint={tintOf}
        endInk={endInk}
        onAyahPress={onAyahPress}
        onAyahLongPress={onAyahLongPress}
        tajweed={tajweed}
        darkPage={darkPage}
        headless={headless}
        edge={tight ? printedEdgeInk(riwayah, page, fontFamily !== FONTS.arabicQuran) : null}
      />
    );
  }

  return (
    // `minHeight`, never a fixed height with `overflow: hidden` — a page
    // that came out a little tall must scroll in the column it was given,
    // not lose its last ayah to a clip nobody can see happening.
    // Under an arch what is over goes above and below: a plate is set in the
    // middle of its niche.
    <View style={{ width, minHeight: height, justifyContent: headless ? 'center' : 'flex-start' }}>
      {/*
        The measurement is taken from an INNER view that is only as tall as
        the text, and this is load-bearing.

        `onLayout` used to sit on the box above, whose `minHeight` is the
        height being fitted TO. So a page that filled two thirds of its box
        measured as exactly full, `measured <= height` was true, `measured
        >= height * FIT_FLOOR` was true, and the fit settled on the first
        pass at a size a third too small — with a band of dead space under
        the last line that no number of passes could ever see, because the
        thing being measured was the floor and not the text.

        This is the same fault the Hafs pages had twice (`pageMeasureEm`,
        and the scrolling column's dead band): a fit is only as good as
        what it measures, and measuring the container instead of the
        content is the way to get a confident wrong answer.
      */}
      <View onLayout={onContentLayout}>
      {blocks.map((block, index) => {
        if (headless && index === 0 && block.kind === 'surah') return null;
        if (block.kind === 'surah') {
          return (
            <SurahBandRow
              key={`s${index}`}
              surah={block.surah}
              width={width}
              rowHeight={lineHeight * BAND_ROWS}
              colors={colors}
              bandScale={0.86}
            />
          );
        }
        if (block.kind === 'basmalah') {
          return (
            <BasmalahRow
              key={`b${index}`}
              width={width}
              rowHeight={lineHeight * BASMALAH_ROWS}
              fontSize={fontSize}
              colors={colors}
            />
          );
        }
        return (
          <Text
            key={`t${index}`}
            allowFontScaling={false}
            style={[
              styles.body,
              {
                fontFamily,
                fontSize,
                lineHeight,
                color: colors.text,
                // The two plates are centred, as every print sets them:
                // justified, eight short lines are held apart by gaps wider
                // than their words.
                textAlign: isFramedPage(page) ? 'center' : TEXT_ALIGN,
              },
            ]}
          >
            {block.ayahs.map(ayah => (
              <Text
                key={`${ayah.surah}:${ayah.ayah}`}
                onPress={() =>
                  onAyahPress?.({ surah: ayah.surah, ayah: ayah.ayah })
                }
                onLongPress={() =>
                  onAyahLongPress?.({ surah: ayah.surah, ayah: ayah.ayah })
                }
                // Nested, so the paragraph stays ONE shaped stream and the
                // letters still join across the boundary — and so the
                // highlight is one unbroken band over the whole ayah rather
                // than a box per line.
                style={(() => {
                  const colour = tintOf(ayah.surah, ayah.ayah);
                  return colour ? { backgroundColor: colour } : undefined;
                })()}
              >
                {(() => {
                  const words = tajweed(ayah.surah, ayah.ayah);
                  // Only when the block holds the whole āyah — the words
                  // are matched by position.
                  if (!words || words.length !== ayah.text.split(/\s+/).filter(Boolean).length) {
                    return ayah.text;
                  }
                  return words.map((w, wi) => (
                    <React.Fragment key={wi}>
                      {wi > 0 ? ' ' : null}
                      <WordRuns word={w} darkPage={darkPage} />
                    </React.Fragment>
                  ));
                })()}
                {/* The mark carries its own no-break space — see
                    `ayahMarkText`, which explains why it must. An ordinary
                    space follows, so the line may still break between one
                    ayah and the next. */}
                <Text
                  style={{
                    color: endInk(ayah.surah, ayah.ayah) ?? colors.accent,
                    fontFamily: ayahMark(ayah.ayah).fontFamily,
                  }}
                >
                  {ayahMark(ayah.ayah).text}
                </Text>
                {' '}
              </Text>
            ))}
          </Text>
        );
      })}
      </View>
    </View>
  );
}

export default React.memo(MushafUnicodePage);


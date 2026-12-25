/**
 * An āyah of the verse view as word blocks (docs/quran-word-study-plan.md
 * §5.4): each word, and one line under it — its meaning, or its root.
 *
 *   The word is drawn from the page's own font, one glyph, in the tajwīd
 *   set when the colours are on; the end medallion is the last block, with
 *   nothing under it. Without the page fonts (not on the device, or one
 *   failed) the words are cut from the bundled text (`textWords`) instead.
 *   An āyah that cannot be cut into the corpus's words is drawn as it
 *   always was, `fallback`: never a meaning under the wrong word.
 *
 *   The blocks flow right to left and wrap, in every app language — the
 *   row sets its own direction, so the first word is at the right whether
 *   the layout around it is left-to-right or right-to-left.
 *
 *   The word being recited is washed, block and all, and its line is in
 *   the accent: the plain āyah lights its word in the accent too.
 *
 * Until the set is ready for the āyah, `fallback` is drawn.
 */
import React, { memo, useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { useAppPalette } from '../../hooks/useAppPalette';
import { SPACING } from '../../theme/tokens';
import { useRecitedWord } from '../audio/RecitedWords';
import { tajweedFontSet } from '../mushafFontStore';
import { findPageForAyah } from '../pages';
import { ayahGlyphWords, PageWordGlyph, type AyahGlyphSet } from '../tajweed/TajweedAyahGlyphs';
import { useMushafPageFont } from '../useMushafPageFont';
import { isolate, spacedRoot, wordRoots } from './labels';
import { bareWord } from './rootPage';
import { basmalahOf, textWords } from './textWords';
import { useWordStudy } from './useWordStudy';

/**
 * A word's glyph, re-rendered only when the word, its font or its ink
 * changes. Each is a native line view that repaints its bitmap off the UI
 * thread whenever it is handed props, and an āyah of blocks is dozens of
 * them: a caption's size changing re-rendered them all for nothing.
 */
const BlockGlyph = memo(PageWordGlyph);

/** The word's size: the coloured āyah's, in the verse view and the sheet. */
export const BLOCK_GLYPH_SIZE = 30;
/** The line under a word, at most this many of its own ems wide. */
const CAPTION_MAX_EM = 9;

export type AyahWordBlocksProps = {
  surah: number;
  ayah: number;
  /** The āyah's bundled text: words to draw when the page fonts are not here. */
  arabic: string;
  glyphs: AyahGlyphSet;
  /** What is under each word. */
  line: 'meaning' | 'root';
  /** A block was tapped. Stable across renders: the list's rows are memoised. */
  onWord: (ayah: number, position: number) => void;
  /** The āyah as it is drawn without blocks. */
  fallback: ReactNode;
  /** The verse view's Arabic text style: for words drawn as text, and the basmalah. */
  arabicStyle: StyleProp<TextStyle>;
  /** The caption's size at the reader's scale. */
  captionSize: number;
  captionLineHeight: number;
};

function AyahWordBlocksInner({
  surah,
  ayah,
  arabic,
  glyphs,
  line,
  onWord,
  fallback,
  arabicStyle,
  captionSize,
  captionLineHeight,
}: AyahWordBlocksProps) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — findPageForAyah() (pageCache).
  'use no memo';
  const { palette, isDark } = useAppPalette();
  const study = useWordStudy(surah, ayah);
  // The word being recited, counted from 0 as the timing counts; −1 for none.
  const litWord = useRecitedWord(surah, ayah);
  const set = glyphs === 'v2' ? 'v2' : tajweedFontSet(isDark);
  const glyphWords = useMemo(() => ayahGlyphWords(surah, ayah, glyphs), [surah, ayah, glyphs]);
  const firstPage = glyphWords[0]?.page ?? findPageForAyah(surah, ayah);
  const lastPage = glyphWords[glyphWords.length - 1]?.page ?? firstPage;
  // Two hooks whatever the āyah, as `TajweedAyahGlyphs` has them: an āyah
  // runs over a page turn at most once.
  const fontA = useMushafPageFont(firstPage, true, 0, set);
  const fontB = useMushafPageFont(lastPage, lastPage !== firstPage, 0, set);
  const count = study.words.length;
  const texts = useMemo(() => (count > 0 ? textWords(surah, ayah, arabic, count) : null), [surah, ayah, arabic, count]);
  const basmalah = useMemo(() => basmalahOf(surah, ayah, arabic), [surah, ayah, arabic]);

  if (study.state !== 'ready' || count === 0) return <>{fallback}</>;
  const pageWords = glyphWords.filter(w => !w.isEnd);
  const medallion = glyphWords.find(w => w.isEnd) ?? null;
  const fromGlyphs = pageWords.length === count && !fontA.failed && !fontB.failed;
  if (!fromGlyphs && !texts) return <>{fallback}</>;
  const familyOf = (page: number) => (page === firstPage ? fontA.family : page === lastPage ? fontB.family : null);
  const ink = palette.textSolid;
  const captionStyle = { fontSize: captionSize, lineHeight: captionLineHeight, maxWidth: CAPTION_MAX_EM * captionSize };

  return (
    <View>
      {basmalah ? <Text style={[arabicStyle, styles.basmalah, { color: palette.text }]}>{basmalah}</Text> : null}
      <View style={styles.flow}>
        {study.words.map((record, i) => {
          const position = i + 1;
          const glyph = pageWords?.[i];
          const root = wordRoots(record.s)[0];
          const under = line === 'root' ? (root ? isolate(spacedRoot(root)) : '') : record.m;
          const spoken = texts?.[i]?.text ?? '';
          return (
            <Pressable
              key={position}
              accessibilityRole="button"
              // Read out without the pause mark the text sets after it: a
              // screen reader says ۖ as a symbol. The block still draws it.
              accessibilityLabel={[bareWord(spoken), record.m].filter(Boolean).join(' — ')}
              onPress={() => onWord(ayah, position)}
              style={({ pressed }) => [
                styles.block,
                // The sheet's own wash for a marked word: `accentBg` is the
                // accent darkened to near the card's colour in dark mode, and
                // a block washed with it showed nothing.
                litWord === i ? { backgroundColor: `${palette.accentSolid}33` } : null,
                pressed ? styles.pressed : null,
              ]}>
              {fromGlyphs && glyph ? (
                <BlockGlyph
                  word={glyph}
                  fontFamily={familyOf(glyph.page)}
                  fontSize={BLOCK_GLYPH_SIZE}
                  color={ink}
                />
              ) : (
                <Text style={[arabicStyle, styles.textWord, { color: palette.text }]}>{spoken}</Text>
              )}
              {/* Two lines at most; an empty line keeps the block's height. */}
              <Text
                numberOfLines={2}
                style={[styles.caption, captionStyle, { color: litWord === i ? palette.accentSolid : palette.muted }]}>
                {under || ' '}
              </Text>
            </Pressable>
          );
        })}
        {fromGlyphs && medallion ? (
          <View style={styles.block}>
            <BlockGlyph word={medallion} fontFamily={familyOf(medallion.page)} fontSize={BLOCK_GLYPH_SIZE} color={ink} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Memoised on everything but `fallback`, which the list builds afresh on
 * every render. What the fallback shows follows from props compared here —
 * the āyah, its text, the colours, the lit word — so it is never stale.
 */
export const AyahWordBlocks = React.memo(AyahWordBlocksInner, (a, b) =>
  (Object.keys(a) as Array<keyof AyahWordBlocksProps>).every(k => k === 'fallback' || a[k] === b[k]),
);

const styles = StyleSheet.create({
  // The row's own direction: right to left whatever the app's layout is.
  flow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    direction: 'rtl',
    rowGap: SPACING.sm,
    alignItems: 'flex-start',
  },
  block: {
    alignItems: 'center',
    paddingHorizontal: SPACING.xs,
    paddingBottom: SPACING.xs,
    borderRadius: SPACING.xs,
  },
  textWord: { textAlign: 'center', marginBottom: 0, paddingBottom: 0 },
  basmalah: { textAlign: 'center' },
  caption: { textAlign: 'center' },
  pressed: { opacity: 0.6 },
});

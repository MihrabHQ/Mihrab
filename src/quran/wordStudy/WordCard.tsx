/**
 * The word card (docs/quran-word-study-plan.md §5.1): the selected word of
 * the āyah sheet's āyah, drawn inside the sheet under the āyah — never a
 * sheet over the sheet.
 *
 *   Layer 1, always: the word in the page's own font, its meaning exactly
 *   as the corpus writes it (brackets mark what the Arabic implies), a
 *   button that reads it aloud, and a chevron.
 *   Layers 2 and 3, expanded: the root with its count, the lemma with its
 *   gloss, and the grammar, a line per stem and the word's other parts.
 *
 * In Arabic the English meaning is not shown at all — the root stands in
 * its place — and the sheet opens the card expanded. Whether it is
 * expanded is the sheet's state for the sitting, not a preference.
 */
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { PlayIcon } from '../audio/PlaybackIcons';
import { speakWord } from '../tajweed/TajweedAyahSection';
import { ayahGlyphWords, TajweedWordGlyph, type AyahGlyphSet } from '../tajweed/TajweedAyahGlyphs';
import type { WordRecord } from './indexBuild';
import { isolate, spacedRoot, wordGrammar, wordRoots } from './labels';
import type { StemSegment } from './parse';
import { wordStudyRoots } from './wordStudyStore';

export const WORD_STUDY_CREDIT_URL = 'https://corpus.quran.com';

const GLYPH_SIZE = 28;

/** How many places each root has — read once, on the first card that needs it. */
function useRootCounts(roots: string[]): Record<string, number> | null {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const key = roots.join(',');
  useEffect(() => {
    let live = true;
    if (roots.length === 0) {
      setCounts({});
      return;
    }
    void wordStudyRoots().then(index => {
      if (!live) return;
      const out: Record<string, number> = {};
      for (const r of roots) if (index?.[r]) out[r] = index[r].n;
      setCounts(out);
    });
    return () => {
      live = false;
    };
    // `key` stands for `roots`, which is a new array every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return counts;
}

export function WordCard({
  surah,
  ayah,
  position,
  word,
  glyphs,
  open,
  onToggle,
  onRoot,
}: {
  surah: number;
  ayah: number;
  /** The word's place in the āyah, from 1 — as the corpus and the layout count. */
  position: number;
  word: WordRecord;
  glyphs: AyahGlyphSet;
  open: boolean;
  onToggle: () => void;
  /** Open a root's page; without it the root line is text. */
  onRoot?: (root: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const rtl = useLayoutRtl();
  const arabic = i18n.language === 'ar';
  const glyph = useMemo(
    () => ayahGlyphWords(surah, ayah, glyphs).find(w => !w.isEnd && w.position === position) ?? null,
    [surah, ayah, glyphs, position],
  );
  const roots = wordRoots(word.s);
  const counts = useRootCounts(open || arabic ? roots : []);
  const grammar = wordGrammar(t, word.s);
  const lemmas = word.s.filter((s): s is StemSegment => s.k === 'stem' && s.lem !== undefined);
  const firstRoot = roots[0];

  return (
    <View style={[styles.card, { borderColor: palette.border, backgroundColor: palette.card }]}>
      <View style={styles.line}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('wordStudy.listen', 'Listen to this word')}
          hitSlop={8}
          onPress={() => speakWord(surah, ayah, position)}
          style={({ pressed }) => [styles.play, { borderColor: palette.border }, pressed && styles.pressed]}>
          <PlayIcon color={palette.accentSolid} size={14} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${arabic ? '' : `${word.m} · `}${t('wordStudy.showMore', 'Show root and grammar')}`}
          onPress={onToggle}
          style={({ pressed }) => [styles.lineMain, pressed && styles.pressed]}>
          {glyph ? (
            <View style={styles.glyph}>
              <TajweedWordGlyph word={glyph} glyphs={glyphs} fontSize={GLYPH_SIZE} color={palette.textSolid} />
            </View>
          ) : null}
          <Text style={[styles.meaning, { color: palette.text }]} numberOfLines={2}>
            {arabic
              ? firstRoot
                ? t('wordStudy.root', { root: isolate(spacedRoot(firstRoot)), defaultValue: 'Root {{root}}' })
                : ''
              : word.m}
          </Text>
          <Text style={[styles.chevron, { color: palette.muted }]}>{open ? '▴' : '▾'}</Text>
        </Pressable>
      </View>

      {open ? (
        <View style={styles.more}>
          {roots.map(r => {
            const line = `${t('wordStudy.root', { root: isolate(spacedRoot(r)), defaultValue: 'Root {{root}}' })}${
              counts?.[r] != null
                ? ` · ${t('wordStudy.rootPlaces', { count: counts[r], defaultValue: '{{count}} places' })}`
                : ''
            }`;
            return onRoot ? (
              <Pressable
                key={r}
                accessibilityRole="button"
                accessibilityLabel={line}
                onPress={() => onRoot(r)}
                style={({ pressed }) => [styles.rootButton, pressed && styles.pressed]}>
                <Text style={[styles.row, styles.rootLine, { color: palette.accentSolid }]}>{line}</Text>
                {/* Onward, which is leftward in a right-to-left layout. */}
                <Text style={[styles.row, { color: palette.accentSolid }]}>{rtl ? '‹' : '›'}</Text>
              </Pressable>
            ) : (
              <Text key={r} style={[styles.row, { color: palette.text }]}>
                {line}
              </Text>
            );
          })}
          {lemmas.map((s, i) => (
            <Text key={i} style={[styles.row, { color: palette.text }]}>
              {t('wordStudy.lemma', { lemma: isolate(s.lem ?? ''), defaultValue: 'Lemma {{lemma}}' })}
              {/* The gloss is English: not shown in Arabic, as the meaning is not. */}
              {s.g && !arabic ? (
                <Text style={{ color: palette.muted }}>{`  ${isolate(`“${s.g}”`)}`}</Text>
              ) : null}
            </Text>
          ))}
          <Text style={[styles.heading, { color: palette.muted }]}>{t('wordStudy.grammar', 'Grammar')}</Text>
          {grammar.stems.map((line, i) => (
            <Text key={i} style={[styles.row, { color: palette.text }]}>
              {line}
            </Text>
          ))}
          {grammar.with ? (
            <Text style={[styles.row, { color: palette.text }]}>
              {t('wordStudy.with', { list: grammar.with, defaultValue: 'With: {{list}}' })}
            </Text>
          ) : null}
          {grammar.ending ? (
            <Text style={[styles.row, { color: palette.text }]}>
              {t('wordStudy.ending', { x: grammar.ending, defaultValue: 'Ending: {{x}}' })}
            </Text>
          ) : null}
          {grammar.attached ? (
            <Text style={[styles.row, { color: palette.text }]}>
              {t('wordStudy.attached', { x: grammar.attached, defaultValue: 'Attached pronoun: {{x}}' })}
            </Text>
          ) : null}
          <Text
            accessibilityRole="link"
            onPress={() => void Linking.openURL(WORD_STUDY_CREDIT_URL)}
            style={[styles.credit, { color: palette.muted }]}>
            {t('wordStudy.credit', 'Quranic Arabic Corpus')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: SPACING.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  play: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lineMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, minHeight: 44 },
  glyph: { flexShrink: 0 },
  meaning: { flex: 1, fontSize: TYPE.callout.fontSize, lineHeight: 21 },
  chevron: { fontSize: TYPE.footnote.fontSize },
  more: { marginTop: SPACING.sm, gap: SPACING.xs },
  heading: { marginTop: SPACING.xs, fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  row: { fontSize: TYPE.footnote.fontSize, lineHeight: 19 },
  // A button's height, for a line of footnote text.
  rootButton: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, minHeight: 32 },
  rootLine: { flexShrink: 1 },
  credit: { marginTop: SPACING.xs, fontSize: TYPE.caption.fontSize, textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
});

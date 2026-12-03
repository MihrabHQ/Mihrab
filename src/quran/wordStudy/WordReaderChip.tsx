/**
 * The word reader's answer in words (docs/quran-word-study-plan.md §5.3):
 * after a hold on the page, with word study on the device, a chip at the
 * foot of the reader for four seconds — the word and its meaning, or in
 * Arabic its root. Shown whether or not anything played, so a word with no
 * timing still answers the hold. A tap on it opens the āyah sheet on that
 * word, its card showing, whatever tab the sheet keeps: the reader asked
 * for this word.
 *
 * It goes with its timer, the next hold, or the sheet opening. It never
 * shares the foot with `WordReaderNotice`: when a release plays nothing the
 * notice says why, and the chip comes after it.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { IS_WEB_APP } from '../../config/webApp';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { onWordReaderRead, subscribeWordReaderSilent } from '../audio/wordReader';
import type { MushafWord } from '../mushafLayout';
import { findPageForAyah } from '../pages';
import type { RiwayahId } from '../riwayat';
import { ayahGlyphWords, TajweedWordGlyph } from '../tajweed/TajweedAyahGlyphs';
import { NOTICE_MS } from '../WordReaderNotice';
import type { WordRecord } from './indexBuild';
import { isolate, spacedRoot, wordRoots } from './labels';
import { wordStudyAyah } from './wordStudyStore';

export const CHIP_MS = 4000;

type Shown = { word: MushafWord; record: WordRecord };

export function WordReaderChip({
  riwayah,
  hidden,
  onOpen,
  bottom = 0,
}: {
  /** The muṣḥaf on screen: the corpus's words are Ḥafṣ's. */
  riwayah: RiwayahId;
  /** The sheet is up: the chip has done its work, or is in the way. */
  hidden: boolean;
  onOpen: (ref: { surah: number; ayah: number }, page: number, word: number, wordAsked: boolean) => void;
  bottom?: number;
}) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const rtl = useLayoutRtl();
  const [shown, setShown] = useState<Shown | null>(null);
  /** The notice is saying why nothing played: the chip waits for it. */
  const [waiting, setWaiting] = useState(false);
  const seq = useRef(0);
  const offered = !IS_WEB_APP && riwayah === 'hafs';

  useEffect(() => {
    if (!offered) return undefined;
    const offRead = onWordReaderRead(word => {
      const mine = ++seq.current;
      setWaiting(false);
      void wordStudyAyah(word.surah, word.ayah).then(entry => {
        if (mine !== seq.current) return; // the next hold took over
        const record = entry?.words[word.position - 1];
        setShown(record ? { word, record } : null);
      });
    });
    const offSilent = subscribeWordReaderSilent(() => setWaiting(true));
    return () => {
      offRead();
      offSilent();
    };
  }, [offered]);

  // The notice's few seconds, then the chip's own.
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => setWaiting(false), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  useEffect(() => {
    if (!shown || waiting) return undefined;
    const timer = setTimeout(() => setShown(null), CHIP_MS);
    return () => clearTimeout(timer);
  }, [shown, waiting]);
  useEffect(() => {
    if (hidden) setShown(null);
  }, [hidden]);

  const glyph = useMemo(
    () =>
      shown
        ? (ayahGlyphWords(shown.word.surah, shown.word.ayah, 'v2').find(
            w => !w.isEnd && w.position === shown.word.position,
          ) ?? null)
        : null,
    [shown],
  );

  if (!shown || waiting || hidden || !offered) return null;
  const arabic = i18n.language === 'ar';
  const root = wordRoots(shown.record.s)[0];
  const text = arabic
    ? root
      ? t('wordStudy.root', { root: isolate(spacedRoot(root)), defaultValue: 'Root {{root}}' })
      : ''
    : shown.record.m;
  const { surah, ayah, position } = shown.word;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityHint={t('wordStudy.showMore', 'Show root and grammar')}
      onPress={() => {
        setShown(null);
        onOpen({ surah, ayah }, findPageForAyah(surah, ayah), position, true);
      }}
      style={({ pressed }) => [
        styles.chip,
        { bottom: bottom + SPACING.lg, backgroundColor: palette.card, borderColor: palette.border },
        pressed && styles.pressed,
      ]}>
      {glyph ? (
        <View style={styles.glyph}>
          <TajweedWordGlyph word={glyph} glyphs="v2" fontSize={24} color={palette.textSolid} />
        </View>
      ) : null}
      {text ? (
        <Text style={[styles.text, { color: palette.text }]} numberOfLines={2}>
          {text}
        </Text>
      ) : null}
      <Text style={[styles.more, { color: palette.muted }]}>{rtl ? '‹' : '›'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    position: 'absolute',
    start: SPACING.lg,
    end: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 48,
  },
  glyph: { flexShrink: 0 },
  text: { flex: 1, fontSize: TYPE.callout.fontSize },
  more: { fontSize: TYPE.callout.fontSize },
  pressed: { opacity: 0.6 },
});

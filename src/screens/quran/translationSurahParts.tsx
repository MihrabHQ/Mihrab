/**
 * The translation reader's styles and a tafsir's row.
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { ownSideAlign } from '../../i18n/foreignText';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { loadTafsirPassage } from '../../quran/tafsir';
import { TYPE, arabicTextStyle } from '../../theme/typography';
import { READING_BASE } from '../../theme/readingText';
import { useReadingText } from '../../hooks/useReadingText';
import { RADIUS, SPACING } from '../../theme/tokens';

/** The list's `initialNumToRender`. */
export const LIST_FIRST_ROWS = 8;
export type AyahRow = {
  ayah: number; // 1-based
  arabic: string;
};

/** How far Amiri Quran's ink can run under its last line, dp (`ayahArabic`). */
const ARABIC_INK_BELOW = 14;

/**
 * Per-row tafsir text (v2.7.40) — lazy: fetched (or read from the offline
 * cache) when the row mounts, so long surahs only load what scrolls into
 * view. Long tafsir collapses to a few lines with a Show-more expand.
 */
export function TafsirRowText({
  surah,
  ayah,
  editionId,
  rtl,
}: {
  surah: number;
  ayah: number;
  editionId: string;
  rtl: boolean;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const readingText = useReadingText();
  const layoutRtl = useLayoutRtl();
  // undefined = loading, null = unavailable (offline + uncached).
  const [passage, setPassage] = useState<
    { text: string; from: number; to: number } | null | undefined
  >(undefined);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setPassage(undefined);
    setExpanded(false);
    void loadTafsirPassage(editionId, surah, ayah).then(loaded => {
      if (!cancelled) setPassage(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [editionId, surah, ayah]);
  const text = passage === undefined ? undefined : (passage?.text ?? null);

  if (text === undefined) {
    return (
      <View style={[styles.skeleton, { backgroundColor: palette.accentBg }]} />
    );
  }
  if (text === null) {
    return (
      <Text
        style={[
          styles.ayahTranslation,
          readingText.style(READING_BASE),
          { color: palette.muted },
        ]}>
        {t(
          'quran.tafsirUnavailable',
          'Tafsir unavailable — connect to the internet once to download it.',
        )}
      </Text>
    );
  }
  // A commentary on a passage (#162): said once, under its first ayah and
  // headed with the ayahs it covers; under the others, where it is.
  const shared = passage != null && passage.from < passage.to;
  if (shared && ayah > passage.from) {
    return (
      <Text
        style={[
          styles.ayahTranslation,
          readingText.style(READING_BASE),
          { color: palette.muted, fontStyle: 'italic' },
        ]}>
        {t('quran.tafsirPassageAbove', {
          defaultValue: 'The tafsir of ayahs {{from}}–{{to}} is under ayah {{from}}.',
          from: passage.from,
          to: passage.to,
        })}
      </Text>
    );
  }
  const long = text.length > 420;
  return (
    <>
      {shared ? (
        <Text style={[styles.tafsirPassageHead, { color: palette.accentSolid }]}>
          {t('quran.tafsirPassage', {
            defaultValue: 'Tafsir of ayahs {{from}}–{{to}}',
            from: passage.from,
            to: passage.to,
          })}
        </Text>
      ) : null}
      <Text
        numberOfLines={expanded ? undefined : 6}
        style={[
          styles.ayahTranslation,
          readingText.style(READING_BASE),
          { color: palette.muted },
          { writingDirection: rtl ? 'rtl' : 'ltr', textAlign: ownSideAlign(rtl, layoutRtl) },
        ]}>
        {text}
      </Text>
      {long ? (
        // Own Pressable — claims the touch so the row's action-sheet press
        // doesn't also fire when expanding the tafsir.
        <Pressable
          hitSlop={6}
          accessibilityRole="button"
          onPress={() => setExpanded(v => !v)}>
          <Text
            style={{
              color: palette.accentSolid,
              fontSize: TYPE.label.fontSize,
              fontWeight: '500',
              marginTop: SPACING.xs,
            }}>
            {expanded
              ? t('quran.showLess', 'Show less')
              : t('quran.showMore', 'Show more')}
          </Text>
        </Pressable>
      ) : null}
    </>
  );
}

/**
 * The header's leading slot: the back arrow and the size control, as one
 * row. Its own sheet rather than a line in `styles` below, because this
 * is header chrome handed to the navigator — it is not laid out with the
 * list, and it is built inside a `setOptions` effect that must not reach
 * for anything that re-renders.
 */
export const headerSide = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  padStart: { paddingStart: SPACING.sm },
});

export const styles = StyleSheet.create({
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  scroll: { padding: SPACING.lg, gap: SPACING.md },
  header: {
    padding: SPACING.xl,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  surahArabic: { fontSize: 32, lineHeight: 62, ...arabicTextStyle('body') }, // tokens-ok-line: display or Arabic scale, sized by hand
  surahRomanized: { fontSize: TYPE.title3.fontSize, fontWeight: '500' },
  surahMeta: { fontSize: TYPE.label.fontSize },
  pagesOffer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 44,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.full,
  },
  pagesOfferText: { flexShrink: 1, fontSize: TYPE.label.fontSize, fontWeight: '600' },
  wordByWordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    // The row is as wide as its two parts, so space-between leaves them
    // touching on iOS: the gap is what keeps the label off the switch.
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
  editionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    // Wraps rather than squeezes. "Tafsir: التفسير الميسر" next to the
    // CHOOSE hint overruns a narrow header, and a row that cannot wrap
    // fits itself by shrinking its children — which truncated the
    // edition's name away and left the bare word "Tafsir". Same fault
    // as the chips in AyahActionSheet, same fix.
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  editionLabel: {
    textAlign: 'center', fontSize: TYPE.label.fontSize, flexShrink: 0 },
  editionHint: {
    fontSize: TYPE.label.fontSize,
    flexShrink: 0,
    fontWeight: '400',
  },
  hideHint: { fontSize: TYPE.label.fontSize, fontWeight: '400', textAlign: 'center', marginTop: SPACING.sm },
  reviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  reviewText: { flex: 1, minWidth: 0 },
  reviewTitle: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  reviewSub: { fontSize: TYPE.footnote.fontSize, marginTop: 1 },
  reviewActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SPACING.sm, marginTop: SPACING.sm },
  reviewSpring: { flex: 1 },
  reviewLeave: { minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACING.xs },
  reviewLeaveText: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  reviewDone: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm, borderRadius: RADIUS.full },
  markRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  markBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  markText: { fontSize: TYPE.callout.fontSize, fontWeight: '600' },
  missedAgain: {
    minHeight: 44,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: SPACING.sm,
  },
  missedAgainText: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  reviewDoneText: { color: '#fff', fontSize: TYPE.callout.fontSize, fontWeight: '600' },
  ayahCard: { padding: SPACING.lg, borderRadius: RADIUS.md, gap: SPACING.md, marginTop: SPACING.md },
  ayahMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
  },
  bookmarkBar: { width: 18, height: 5, borderRadius: RADIUS.xs },
  markerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  markerDot: { width: 6, height: 6, borderRadius: RADIUS.full },
  markerLabel: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  ayahNumber: { fontSize: TYPE.footnote.fontSize, fontWeight: '500', fontVariant: ['tabular-nums'] },
  basmalah: { textAlign: 'center' },
  sizeButton: { height: 36, minWidth: 36, alignItems: 'center', justifyContent: 'center' },
  sizeGlyph: { fontSize: TYPE.headline.fontSize, fontWeight: '500' },
  ayahArabic: {
    fontSize: TYPE.title2.fontSize,
    // Amiri Quran carries tall stacked diacritics — ~2.2× line height
    // keeps fatha/kasra clusters unclipped (see arabicTextStyle docs).
    lineHeight: 54,
    // Room under the last line, taken back from the layout. The face's
    // ink runs below the line it is set on — the tail of a final م with a
    // kasra under it ("ٱلرَّحِيمِ", "ٱلْعَظِيمِ") — and a Text is cut at its own
    // bottom edge, which is the last line's. The padding moves that edge
    // down past the ink; the margin keeps what follows where it was.
    paddingBottom: ARABIC_INK_BELOW,
    marginBottom: -ARABIC_INK_BELOW,
    // textAlign is set where it is drawn: which word means the right edge
    // depends on the layout's direction (foreignText.ownSideAlign).
    writingDirection: 'rtl',
    ...arabicTextStyle('quran'),
  },
  // The page-font āyah lays itself out in lines; the air the text had.
  ayahGlyphs: { paddingVertical: SPACING.xs },
  tafsirPassageHead: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '500',
    marginBottom: SPACING.xs,
  },
  ayahTranslation: { fontSize: TYPE.callout.fontSize, lineHeight: 22 },
  // A prompt rather than a placeholder; and upright, since Arabic has no italic to slant into.
  maskedUpright: { fontStyle: 'normal' },
  masked: {
    fontSize: TYPE.callout.fontSize,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: SPACING.md,
  },
  skeleton: { height: 14, borderRadius: RADIUS.sm, opacity: 0.5, marginTop: SPACING.xs },
  comingSoon: { padding: SPACING.xl, borderRadius: RADIUS.md, alignItems: 'center', gap: SPACING.sm, marginTop: SPACING.md },
  comingSoonText: { fontSize: TYPE.callout.fontSize, textAlign: 'center', fontWeight: '400' },
});

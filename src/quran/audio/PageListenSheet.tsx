/**
 * The recitation's options for the page on screen, from the headphones in the
 * muṣḥaf's header (MushafSurahScreen). The same controls as in an āyah's
 * sheet, opened on the page: "This page" first, then on from its first āyah,
 * a range, or the surah.
 */
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { ResponsiveModal } from '../../responsive/ResponsiveModal';
import { SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import { pageAyahSpan } from '../pages';
import { findSurah } from '../quran';
import type { RiwayahId } from '../riwayat';
import { surahName } from '../surahName';
import { RecitationControls } from './RecitationControls';

export function PageListenSheet({
  visible,
  page,
  opened,
  riwayah,
  onClose,
}: {
  visible: boolean;
  page: number;
  /**
   * The surah the reader opened. Where it begins on this page, under the end
   * of another, it is the one "Range" and "Whole surah" are about: Yā-Sīn's
   * page starts with the last of Fāṭir.
   */
  opened: number;
  riwayah: RiwayahId;
  onClose: () => void;
}) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — pageAyahSpan() (pageCache); surahName() (i18n.language)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  // The range is typed here, and a Modal on Android does not make room for
  // the keyboard by itself.
  const keyboard = useKeyboardInset();
  const span = pageAyahSpan(page, riwayah);
  if (!span) return null;
  const at = opened > span.from.surah && opened <= span.to.surah ? { surah: opened, ayah: 1 } : span.from;
  const surah = findSurah(at.surah);
  return (
    <ResponsiveModal visible={visible} onClose={onClose} maxHeightRatio={0.88} closeLabel={t('common.close', 'Close')}>
      <View testID="page-listen-sheet" style={[styles.sheet, { paddingBottom: keyboard }]}>
        <View>
          <Text accessibilityRole="header" style={[typeStyle('title3'), { color: palette.text }]}>
            {t('quran.listenToPage', 'Listen to this page')}
          </Text>
          <Text style={[typeStyle('footnote'), { color: palette.muted }]}>
            {[surah ? surahName(surah, i18n.language) : null, t('quran.pageShort', { defaultValue: 'p. {{page}}', page })]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <RecitationControls surahNumber={at.surah} ayah={at.ayah} page={page} onStartPlayback={onClose} />
        </ScrollView>
      </View>
    </ResponsiveModal>
  );
}

const styles = StyleSheet.create({
  sheet: { flexShrink: 1, gap: SPACING.md },
  scroll: { flexGrow: 0, flexShrink: 1 },
});

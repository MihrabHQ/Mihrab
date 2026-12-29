/**
 * The muṣḥaf's index laid over the page, in a window with no room to keep it
 * beside the page (`sidebarShown`): opened by the button in the header, put
 * away by a choice, a press beside it, or Esc.
 */
import { useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../hooks/useAppPalette';
import { MushafIndexSidebar } from './MushafIndexSidebar';
import type { RiwayahId } from './riwayat';

export function MushafIndexOver({
  currentPage,
  riwayah,
  topInset,
  onSelectPage,
  onClose,
}: {
  currentPage: number;
  riwayah: RiwayahId;
  topInset: number;
  onSelectPage: (page: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);
  return (
    <View style={[StyleSheet.absoluteFill, styles.row]}>
      <MushafIndexSidebar
        currentPage={currentPage}
        riwayah={riwayah}
        topInset={topInset}
        onSelectPage={page => {
          onClose();
          onSelectPage(page);
        }}
      />
      <Pressable
        testID="mushaf-index-close"
        accessibilityRole="button"
        accessibilityLabel={t('common.close', 'Close')}
        onPress={onClose}
        style={[styles.rest, { backgroundColor: palette.overlay }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  rest: { flex: 1 },
});

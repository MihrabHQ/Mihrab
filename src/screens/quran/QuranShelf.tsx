/**
 * The Qur'an tab's shelf: one row that goes sideways, for what is worth
 * having here and is not what the tab was opened for. Each was a row of its
 * own, and together they put the surah list under the fold of a small phone;
 * here they take one row, and the next card shows at the edge, so that it is
 * seen to go on.
 *
 * ONE ORDER, whatever is running: the hifz to practise before it is due, then
 * what is recommended now. The khatmah and hifz themselves are doors of their
 * own, above it (`QuranDoors`).
 */
import { useRef } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { KeepsSideways } from '../../navigation/KeepsSideways';
import type { HifzRun } from '../../quran/hifz';
import { desktopLayout } from '../../responsive/breakpoints';
import { useWindowSize } from '../../responsive/windowSize';
import { SPACING } from '../../theme/tokens';
import { LIST_PADDING } from './quranScreenParts';
import { ReadRecommendations } from './ReadRecommendations';

/** A card's width: never the whole row, so the next one shows. */
export const shelfTileWidth = (window: number) => Math.round(Math.min(220, Math.max(168, window * 0.52)));

export function QuranShelf({
  onRead,
  onPractise,
  lines = desktopLayout,
}: {
  onRead: (surah: number, ayah: number) => void;
  onPractise: (run: HifzRun) => void;
  /** In as many lines as they need: beside the list, on a wide page, there is room. */
  lines?: boolean;
}) {
  const rtl = useLayoutRtl();
  const tile = shelfTileWidth(useWindowSize().width);
  const row = useRef<ScrollViewInstance>(null);
  const touched = useRef(false);
  // The app mirrors by layout, which a sideways scroll view does not follow:
  // its offset still counts from the left, where a mirrored row ends.
  const toStart = () => {
    if (rtl && !touched.current) row.current?.scrollToEnd({ animated: false });
  };
  // A mouse has no way along a row: on a computer the cards stand in as many
  // lines as they need.
  if (lines) {
    return (
      <View testID="quran-shelf" style={styles.lines}>
        <ReadRecommendations width={tile} grow onRead={onRead} onPractise={onPractise} />
      </View>
    );
  }
  return (
    <KeepsSideways>
      <ScrollView
        ref={row}
        horizontal
        testID="quran-shelf"
        showsHorizontalScrollIndicator={false}
        directionalLockEnabled
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={toStart}
        onScrollBeginDrag={() => {
          touched.current = true;
        }}
        style={styles.shelf}
        contentContainerStyle={styles.row}>
        <ReadRecommendations width={tile} onRead={onRead} onPractise={onPractise} />
      </ScrollView>
    </KeepsSideways>
  );
}

const styles = StyleSheet.create({
  // To the edges of the page, so the cards go off it rather than stop short.
  shelf: { flexGrow: 0, marginHorizontal: -LIST_PADDING },
  lines: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, alignItems: 'stretch' },
  row: { gap: SPACING.sm, paddingHorizontal: LIST_PADDING, alignItems: 'stretch' },
});

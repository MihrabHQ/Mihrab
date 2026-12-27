/**
 * The Qur'an tab's shelf: one row that goes sideways, for what is worth
 * having here and is not what the tab was opened for. The ayah of the day,
 * what is recommended now, the hifz to practise before it is due, and what
 * has not been begun. Each was a row of its own, and together they put the
 * surah list under the fold of a small phone; here they take one row, and the
 * next card shows at the edge, so that it is seen to go on.
 *
 * Somebody who has begun neither a khatmah nor hifz finds those second, after
 * the ayah; for everyone else what is left to begin is at the far end.
 */
import { useRef } from 'react';
import { ScrollView, StyleSheet, type ScrollViewInstance } from 'react-native';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { KeepsSideways } from '../../navigation/KeepsSideways';
import type { HifzRun } from '../../quran/hifz';
import { activeKhatmah } from '../../quran/khatmahProgress';
import { useQuranHifz, useQuranState } from '../../quran/quranState';
import type { RiwayahId } from '../../quran/riwayat';
import { useWindowSize } from '../../responsive/windowSize';
import { SPACING } from '../../theme/tokens';
import { AyahOfDay } from './AyahOfDay';
import { LIST_PADDING } from './quranScreenParts';
import { ReadRecommendations } from './ReadRecommendations';
import { StartButtons } from './StartButtons';

/** A card's width, and the ayah's: never the whole row, so the next one shows. */
export function shelfWidths(window: number): { tile: number; wide: number } {
  return {
    tile: Math.round(Math.min(220, Math.max(168, window * 0.52))),
    wide: Math.round(Math.min(320, Math.max(220, window * 0.76))),
  };
}

export function QuranShelf({
  riwayah,
  onRead,
  onPractise,
}: {
  riwayah: RiwayahId;
  onRead: (surah: number, ayah: number) => void;
  onPractise: (run: HifzRun) => void;
}) {
  const rtl = useLayoutRtl();
  const { width } = useWindowSize();
  const { tile, wide } = shelfWidths(width);
  const running = activeKhatmah(useQuranState()) != null;
  const holds = (useQuranHifz()?.portions.length ?? 0) > 0;
  const row = useRef<ScrollViewInstance>(null);
  const touched = useRef(false);
  // The app mirrors by layout, which a sideways scroll view does not follow:
  // its offset still counts from the left, where a mirrored row ends.
  const toStart = () => {
    if (rtl && !touched.current) row.current?.scrollToEnd({ animated: false });
  };
  const starts = <StartButtons key="starts" width={tile} />;
  const fresh = !running && !holds;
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
        <AyahOfDay riwayah={riwayah} tile={wide} />
        {fresh ? starts : null}
        <ReadRecommendations width={tile} onRead={onRead} onPractise={onPractise} />
        {fresh ? null : starts}
      </ScrollView>
    </KeepsSideways>
  );
}

const styles = StyleSheet.create({
  // To the edges of the page, so the cards go off it rather than stop short.
  shelf: { flexGrow: 0, marginHorizontal: -LIST_PADDING },
  row: { gap: SPACING.sm, paddingHorizontal: LIST_PADDING, alignItems: 'stretch' },
});

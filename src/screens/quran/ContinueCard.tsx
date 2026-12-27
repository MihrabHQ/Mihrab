/**
 * The ways back into the book (#41): the reading marker, and the bookmarks
 * put on this page, a row each, from the selector Home's card draws from
 * (`selectQuranCardState`), so that the two cannot disagree about where
 * "Continue reading" leads. The khatmah's own way back is its row in the
 * Today card. Nothing to continue, no card: the tab IS the way in.
 */
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { findSurah } from '../../quran/quran';
import type { QuranCardState } from '../../quran/quranCardState';
import { BOOKMARK_COLORS, READING_COLOR } from '../../quran/quranState';
import type { LastRead, QuranBookmark } from '../../quran/quranTypes';
import { surahName } from '../../quran/surahName';
import { cardEdgeStyle } from '../../theme/chrome';
import { QuranBookIcon } from '../../theme/icons';
import { RADIUS } from '../../theme/tokens';
import { DayRow } from './DayRow';

export function ContinueCard({
  state,
  onOpenReading,
  onOpenBookmark,
}: {
  state: QuranCardState;
  onOpenReading: (marker: LastRead) => void;
  onOpenBookmark: (bookmark: QuranBookmark) => void;
}) {
  'use no memo'; // reads on every render what the React Compiler
  // cannot see change — surahName() (i18n.language)
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const { reading, shortcuts } = state;
  if (!reading && shortcuts.length === 0) return null;
  const row = (key: string, title: string, color: string, at: LastRead | QuranBookmark, open: () => void, divided: boolean) => {
    const surah = findSurah(at.surah);
    const where = `${surah ? surahName(surah, i18n.language) : ''} \u2068${at.surah}:${at.ayah}\u2069`;
    return (
      <DayRow
        key={key}
        // In the place's own colour, so the row says which of them it is.
        icon={<QuranBookIcon color={color} size={18} />}
        wash={`${color}1F`}
        title={title}
        sub={`${where} · ${t('home.pageNumber', { defaultValue: 'page {{page}}', page: at.page })}`}
        label={`${title} · ${where}`}
        onPress={open}
        divided={divided}
      />
    );
  };
  return (
    <View style={[styles.card, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
      {reading
        ? row('reading', t('quran.continueReading', 'Continue reading'), READING_COLOR, reading, () => onOpenReading(reading), false)
        : null}
      {shortcuts.map((b, i) =>
        row(b.id, t('quran.bookmarkDoor', 'Bookmark'), BOOKMARK_COLORS[b.color], b, () => onOpenBookmark(b), reading != null || i > 0),
      )}
    </View>
  );
}

const styles = StyleSheet.create({ card: { borderRadius: RADIUS.md } });

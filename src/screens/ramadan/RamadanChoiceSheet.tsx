/**
 * The sheet the Ramadan questions are asked in (docs/ramadan-excused-plan.md
 * §4.3): "Has Ramadan been announced?", "Eid, or the 30th day?", and the
 * same choices from Settings.
 *
 * Drawn as `LogPassedPrayerSheet` is — one card, the question as a line of
 * prose, the answers as rows, cancel as the quiet last row — and never as a
 * system alert (`__tests__/choiceSheetNotADialog.test.ts`). It decides
 * nothing: the caller hands it the question and the answers and is told
 * which was picked.
 *
 * The start question carries the Imsak choice the first time it is asked
 * in a year (`extra`), as one more row that opens its own picker.
 */
import { memo, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { RowDivider } from '../../components/ui/Group';
import { cardEdgeStyle } from '../../theme/chrome';
import { LAYOUT, RADIUS, SPACING } from '../../theme/tokens';
import { TYPE, typeStyle } from '../../theme/typography';
import { useBookPaneInset } from '../../native/FoldPosture';

export type ChoiceSheetQuestion<T extends string> = {
  title: string;
  body: string;
  answers: readonly { id: T; label: string }[];
};

type Props<T extends string> = {
  question: ChoiceSheetQuestion<T> | null;
  onAnswer: (id: T) => void;
  onCancel: () => void;
  /** Rows under the answers — the Imsak choice, once a year. */
  extra?: ReactNode;
};

function RamadanChoiceSheetImpl<T extends string>({ question, onAnswer, onCancel, extra }: Props<T>) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const bookInset = useBookPaneInset(SPACING.xxl);
  return (
    <Modal
      visible={question != null}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}>
      <Pressable
        accessible={false}
        style={[styles.scrim, bookInset, { backgroundColor: palette.overlay }]}
        onPress={onCancel}>
        <Pressable
          accessible={false}
          accessibilityLabel={question?.title ?? ''}
          style={[styles.sheet, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}
          onPress={() => {}}>
          <View style={styles.head}>
            <Text style={[styles.title, { color: palette.text }]} accessibilityRole="header">
              {question?.title ?? ''}
            </Text>
            <Text style={[typeStyle('footnote'), styles.message, { color: palette.muted }]}>
              {question?.body ?? ''}
            </Text>
          </View>
          {(question?.answers ?? []).map(a => (
            <View key={a.id}>
              <RowDivider inset={LAYOUT.gutter} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={a.label}
                onPress={() => onAnswer(a.id)}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.controlBg }]}>
                <Text style={[typeStyle('headline'), { color: palette.text }]}>{a.label}</Text>
              </Pressable>
            </View>
          ))}
          {extra ? (
            <>
              <RowDivider inset={0} />
              {extra}
            </>
          ) : null}
          <RowDivider inset={0} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel', 'Cancel')}
            onPress={onCancel}
            style={({ pressed }) => [styles.row, styles.cancel, pressed && { backgroundColor: palette.controlBg }]}>
            <Text style={[typeStyle('headline'), { color: palette.muted }]}>{t('common.cancel', 'Cancel')}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export const RamadanChoiceSheet = memo(RamadanChoiceSheetImpl) as typeof RamadanChoiceSheetImpl;

export const choiceSheetStyles = StyleSheet.create({
  row: {
    paddingHorizontal: LAYOUT.gutter,
    minHeight: SPACING.xxxl,
    justifyContent: 'center',
  },
});

const styles = StyleSheet.create({
  scrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xxl },
  sheet: { width: '100%', maxWidth: 380, borderRadius: RADIUS.xl, overflow: 'hidden' },
  head: { paddingHorizontal: LAYOUT.gutter, paddingTop: SPACING.lg, paddingBottom: SPACING.md, gap: 2 },
  title: { fontSize: TYPE.title3.fontSize, fontWeight: '500' },
  message: { marginTop: SPACING.xs },
  row: choiceSheetStyles.row,
  cancel: { alignItems: 'center' },
});

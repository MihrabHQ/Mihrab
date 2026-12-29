// hover-ok: list-row / settings-row / sheet pressables. Hover-state
// treatment would visually noise these dense surfaces; the touch
// feedback (pressed opacity / ripple) is the right affordance here.
import React, { memo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { cardEdgeStyle, rowDividerStyle } from '../../theme/chrome';
import type { AppPalette } from '../../theme/appPalette';
import type { AppLanguage } from '../../settings/types';
import { APP_LANGUAGES } from '../../i18n/languages';
import { useSystemNavigationReserve } from '../../navigation/tabBarInset';
import { CheckIcon } from '../../theme/icons';
import { SPACING } from '../../theme/tokens';
import { modalStyles } from './modalStyles';
import { useSheetPadding } from '../../responsive/sheetSides';

/** Shared with the share sheet's own picker — see `i18n/languages`. */
const LANGUAGES = APP_LANGUAGES;

/** How tall a sheet with more rows than fit is, to end half way down one; null while unmeasured or where all fit. */
export function cutMidRow({ head, row, rows, foot, most }: { head: number; row: number; rows: number; foot: number; most: number }): number | null {
  if (!(row > 0)) return null;
  const room = most - head - foot;
  if (rows * row <= room) return null;
  const whole = Math.floor(room / row - 0.5);
  return Math.round(head + foot + (Math.max(1, whole) + 0.5) * row);
}

type Props = {
  visible: boolean;
  current: AppLanguage;
  palette: AppPalette;
  onSelect: (lang: AppLanguage) => void;
  onClose: () => void;
};

export const LanguageModal = memo(function LanguageModal({
  visible,
  current,
  palette,
  onSelect,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const sheetPad = useSheetPadding();
  const navigationReserve = useSystemNavigationReserve();
  const { height } = useWindowDimensions();
  const [head, setHead] = useState(0);
  const [row, setRow] = useState(0);
  const listH = cutMidRow({ head: head + SPACING.md, row, rows: LANGUAGES.length, foot: navigationReserve, most: height * 0.72 });
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={[modalStyles.root, sheetPad]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={[modalStyles.fill, { backgroundColor: palette.overlay }]}
          onPress={onClose}
        />
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('settings.language')}
          style={[
            modalStyles.sheet,
            // Ends in the middle of a row, so that it is seen to go on: at 72%
            // of the screen it ended on a row's edge, and Chinese was never found.
            listH != null && { maxHeight: listH },
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
            // The sheet sits on the window's bottom edge, which under
            // edge-to-edge is behind the system's navigation. Without this the
            // last row of the list is under the navigation bar and cannot be
            // tapped.
            { paddingBottom: navigationReserve },
          ]}
        >
          <Text onLayout={e => setHead(e.nativeEvent.layout.height)} style={[modalStyles.title, { color: palette.text }]}>
            {t('settings.language')}
          </Text>
          <FlatList
            data={LANGUAGES}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <Pressable
                onLayout={item.id === LANGUAGES[0]?.id ? e => setRow(e.nativeEvent.layout.height) : undefined}
                accessibilityRole="radio"
                accessibilityLabel={item.label}
                accessibilityLanguage={item.id}
                accessibilityState={{ selected: current === item.id }}
                style={[
                  modalStyles.row,
                  rowDividerStyle(palette),
                  current === item.id && { backgroundColor: palette.bg },
                ]}
                onPress={() => {
                  onSelect(item.id);
                  onClose();
                }}
              >
                <View style={modalStyles.soundRowContent}>
                  <Text style={[modalStyles.rowLabel, modalStyles.soundRowText, { color: palette.text }]}>
                    {item.label}
                  </Text>
                  {current === item.id ? <CheckIcon size={18} color={palette.accentSolid} /> : null}
                </View>
              </Pressable>
            )}
          />
        </View>
      </View>
    </Modal>
  );
});

// hover-ok: list-row / settings-row / sheet pressables. Hover-state
// treatment would visually noise these dense surfaces; the touch
// feedback (pressed opacity / ripple) is the right affordance here.
import React, { memo } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { cardEdgeStyle, rowDividerStyle } from '../../theme/chrome';
import type { AppPalette } from '../../theme/appPalette';
import { ALERT_STAYS, type AlertStay } from '../../notifications/alertStay';
import { useSystemNavigationReserve } from '../../navigation/tabBarInset';
import { modalStyles } from './modalStyles';
import { useSheetPadding } from '../../responsive/sheetSides';

type Props = {
  visible: boolean;
  current: AlertStay;
  palette: AppPalette;
  onSelect: (stay: AlertStay) => void;
  onClose: () => void;
};

/** What a choice is called, here and in the row that opens this. */
export function alertStayLabel(t: TFunction, stay: AlertStay): string {
  if (stay === 'adhan') return t('settings.prayerAlertStayAdhan');
  if (stay === 'end') return t('settings.prayerAlertStayEnd');
  return t('settings.minutesOption', { count: Number(stay) });
}

/** How long the full-screen prayer alert stays (#180, notifications/alertStay.ts). */
export const AlertStayModal = memo(function AlertStayModal({
  visible,
  current,
  palette,
  onSelect,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const sheetPad = useSheetPadding();
  const sheetTitle = t('settings.prayerAlertStay');
  const navigationReserve = useSystemNavigationReserve();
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
          accessibilityLabel={sheetTitle}
          style={[
            modalStyles.sheet,
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
            // The sheet sits on the window's bottom edge, which under
            // edge-to-edge is behind the system's navigation. Without this the
            // last row of the list is under the navigation bar and cannot be
            // tapped.
            { paddingBottom: navigationReserve },
          ]}
        >
          <Text style={[modalStyles.title, { color: palette.text }]}>
            {sheetTitle}
          </Text>
          <FlatList
            data={ALERT_STAYS}
            keyExtractor={item => item}
            renderItem={({ item }) => {
              const label = alertStayLabel(t, item);
              return (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: current === item }}
                  style={[
                    modalStyles.row,
                    rowDividerStyle(palette),
                    current === item && { backgroundColor: palette.bg },
                  ]}
                  onPress={() => {
                    onSelect(item);
                    onClose();
                  }}
                >
                  <Text style={[modalStyles.rowLabel, { color: palette.text }]}>
                    {label}
                  </Text>
                </Pressable>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
});

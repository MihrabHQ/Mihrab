// hover-ok: list-row / settings-row / sheet pressables. Hover-state
// treatment would visually noise these dense surfaces; the touch
// feedback (pressed opacity / ripple) is the right affordance here.
import { memo } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { cardEdgeStyle, rowDividerStyle } from '../../theme/chrome';
import type { AppPalette } from '../../theme/appPalette';
import { useSystemNavigationReserve } from '../../navigation/tabBarInset';
import { modalStyles } from './modalStyles';
import { useSheetPadding } from '../../responsive/sheetSides';
import { IMSAK_RULES, type ImsakRule } from '../../providers/imsak';

/** How a rule reads: "As the source gives it", "At Fajr", "10 min before Fajr". */
export function imsakRuleLabel(rule: ImsakRule, t: TFunction): string {
  if (rule === 'source') return t('settings.imsakRule_source', 'As the source gives it');
  if (rule === 0) return t('settings.imsakRule_atFajr', 'At Fajr');
  return t('settings.imsakRule_before', { count: rule, defaultValue: '{{count}} min before Fajr' });
}

/**
 * "When is Imsak?" — the six rules of `providers/imsak.ts`. The sibling of
 * `MinutesPickerModal`; that one lists bare minutes, this one names its
 * first choice, which is not a number.
 */
function ImsakRuleModalImpl({
  visible,
  current,
  palette,
  onSelect,
  onClose,
}: {
  visible: boolean;
  current: ImsakRule;
  palette: AppPalette;
  onSelect: (rule: ImsakRule) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const sheetPad = useSheetPadding();
  const navigationReserve = useSystemNavigationReserve();
  const title = t('settings.imsakRule', 'Imsak');
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[modalStyles.root, sheetPad]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={[modalStyles.fill, { backgroundColor: palette.overlay }]}
          onPress={onClose}
        />
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={title}
          style={[
            modalStyles.sheet,
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
            { paddingBottom: navigationReserve },
          ]}
        >
          <Text style={[modalStyles.title, { color: palette.text }]}>{title}</Text>
          <FlatList
            data={[...IMSAK_RULES]}
            keyExtractor={item => String(item)}
            renderItem={({ item }) => {
              const label = imsakRuleLabel(item, t);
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
                  <Text style={[modalStyles.rowLabel, { color: palette.text }]}>{label}</Text>
                </Pressable>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

export const ImsakRuleModal = memo(ImsakRuleModalImpl);

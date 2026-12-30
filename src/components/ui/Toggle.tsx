/**
 * The app's switch. One, because the platforms' own each brought a fault:
 *
 *   Android keeps 48 points of height for it, so a row with a switch and one
 *   word was taller than a row with a switch and two lines under it.
 *   Off was the card's hairline colour on a white card: under Light, a white
 *   thumb on nothing — a switch that could not be seen to be one.
 */
import { memo } from 'react';
import { Platform, StyleSheet, Switch, type SwitchProps } from 'react-native';
import { useAppPalette } from '../../hooks/useAppPalette';
import { SPACING } from '../../theme/tokens';
import { withAlpha } from '../../quran/ayahMarks';

type Props = Pick<SwitchProps, 'value' | 'disabled' | 'onValueChange' | 'testID' | 'accessibilityLabel'>;

export const Toggle = memo(function Toggle(props: Props) {
  const { palette } = useAppPalette();
  return (
    <Switch
      {...props}
      trackColor={{ true: palette.accentSolid, false: withAlpha(String(palette.mutedSolid), 0.45) }}
      thumbColor="#ffffff" // tokens-ok-line: a Switch thumb stays light in both states so it reads against either track
      style={styles.toggle}
    />
  );
});

const styles = StyleSheet.create({
  toggle: Platform.OS === 'android' ? { marginVertical: -SPACING.md } : {},
});

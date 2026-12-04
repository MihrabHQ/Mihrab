import { memo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useAppPalette } from '../../hooks/useAppPalette';
import { tabularNumeralStyle } from '../../theme/textScale';
import { SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';

/**
 * The instruction under the dial: "Turn right 32°", or "Facing the Qibla"
 * in the accent once the reader has arrived (issue #146). One line of
 * fixed height, so the dial above it does not shift as the words change.
 */
type TurnLineProps = { text: string; facing: boolean };

function TurnLineImpl({ text, facing }: TurnLineProps) {
  const { palette } = useAppPalette();
  return (
    <Text
      testID="compass-turn"
      numberOfLines={1}
      adjustsFontSizeToFit
      style={[
        styles.line,
        tabularNumeralStyle,
        { color: facing ? palette.accent : palette.text },
      ]}>
      {text}
    </Text>
  );
}

export const TurnLine = memo(TurnLineImpl);

const styles = StyleSheet.create({
  line: {
    fontSize: TYPE.title3.fontSize,
    lineHeight: TYPE.title3.lineHeight,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: SPACING.xs,
  },
});

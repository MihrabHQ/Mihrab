/**
 * Under a dua read one at a time: ONE BUTTON, in one place.
 *
 * It counts while there is something to count, and is the way on once there
 * is not, so a whole group is said without the thumb looking for anything.
 * Either side of it, a step back and a step past. It sits at the foot, and
 * what comes and goes (the reset) does so above it: the button never moves.
 */
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { CheckIcon, ChevronIcon } from '../../theme/icons';
import { TABULAR_MAX_FONT_SCALE, tabularNumeralStyle } from '../../theme/textScale';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';

type Props = {
  /** Null where the dua is said once. */
  counter: { count: number; target: number; onCount: () => void; onReset: () => void } | null;
  /** Said as often as it is to be. */
  ready: boolean;
  /** Little height to stand in: a lower button, and the reset on its line. */
  short: boolean;
  first: boolean;
  last: boolean;
  onBack: () => void;
  /** The big button, once `ready`. */
  onNext: () => void;
  /** The small one: past this dua, counted or not; past the last, to the end. */
  onSkip: () => void;
};

export const DuaFoot = memo(function DuaFoot({ counter, ready, short, first, last, onBack, onNext, onSkip }: Props) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const side = (to: 'back' | 'forward', label: string, off: boolean, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [styles.side, short && styles.low, pressed && { backgroundColor: palette.controlBg }, off && styles.off]}
      testID={`duas-${to}`}
    >
      {to === 'forward' && last ? (
        <CheckIcon size={22} color={palette.accentSolid} />
      ) : (
        <ChevronIcon to={to} size={22} color={palette.accentSolid} />
      )}
    </Pressable>
  );
  const reset = counter ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('tasbih.reset', 'Reset')}
          accessibilityState={{ disabled: counter.count === 0 }}
          disabled={counter.count === 0}
          onPress={counter.onReset}
          hitSlop={8}
          style={[styles.reset, counter.count === 0 && styles.hidden]}
        >
          <Text style={[styles.small, { color: palette.muted }]} maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
            {t('tasbih.reset', 'Reset')}
          </Text>
        </Pressable>
      ) : null;
  return (
    <View style={styles.foot}>
      {short ? null : reset}
      <View style={styles.row}>
        {short ? reset : null}
        {side('back', t('tasbih.prev', 'Previous'), first, onBack)}
        {counter && !ready ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('duas.tapToCount', 'Tap to count')}
            accessibilityValue={{ now: counter.count, min: 0, max: counter.target, text: `${counter.count} / ${counter.target}` }}
            onPress={counter.onCount}
            style={({ pressed }) => [styles.main, short && styles.low, { backgroundColor: pressed ? palette.controlBg : palette.accentBg }]}
            testID="duas-main"
          >
            <View style={styles.count}>
              <Text style={[styles.number, tabularNumeralStyle, { color: palette.text }]} maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
                {counter.count}
              </Text>
              <Text style={[styles.of, tabularNumeralStyle, { color: palette.muted }]} maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
                / {counter.target}
              </Text>
            </View>
            <View style={[styles.strip, { width: `${(100 * counter.count) / counter.target}%`, backgroundColor: palette.accentSolid }]} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(last ? 'common.done' : 'duas.next')}
            onPress={onNext}
            style={({ pressed }) => [styles.main, short && styles.low, { backgroundColor: palette.accentSolid, opacity: pressed ? 0.85 : 1 }]}
            testID="duas-main"
          >
            <Text style={[styles.next, { color: palette.onAccent }]} maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
              {t(last ? 'common.done' : 'duas.next')}
            </Text>
          </Pressable>
        )}
        {side('forward', t(last ? 'common.done' : 'tasbih.skip'), last && ready, onSkip)}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  foot: { gap: SPACING.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  side: { width: 48, height: 64, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.25 },
  main: { flex: 1, minHeight: 72, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  low: { minHeight: 48, height: 48 },
  // "1 / 3" is read from the left in every language.
  count: { direction: 'ltr', flexDirection: 'row', alignItems: 'baseline', gap: SPACING.sm },
  number: { fontSize: TYPE.title1.fontSize, fontWeight: '500' },
  of: { fontSize: TYPE.body.fontSize },
  // How far, along the button's own foot, from the side the page is read from.
  strip: { position: 'absolute', start: 0, bottom: 0, height: 4 },
  next: { fontSize: TYPE.title3.fontSize, fontWeight: '500' },
  reset: { alignSelf: 'center', paddingHorizontal: SPACING.lg, paddingVertical: SPACING.xs },
  small: { fontSize: TYPE.footnote.fontSize },
  hidden: { opacity: 0 },
});

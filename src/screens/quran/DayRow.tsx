/**
 * One row of the Qur'an tab's Today card: what to do, a line about it, and
 * at the end what records it as done. The khatmah's and the revision's rows
 * are both this, so that a day with one, the other or both looks the same.
 */
// hover-ok: a list row, as the rows it sits among.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppPalette } from '../../hooks/useAppPalette';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { CheckIcon } from '../../theme/icons';

export function DayRow({
  icon,
  wash,
  title,
  sub,
  progress,
  label,
  expanded,
  onPress,
  divided,
  children,
}: {
  /** Absent on a second row of the same kind: its place is kept. */
  icon?: ReactNode;
  /** What the icon stands on. */
  wash?: string;
  title: string;
  sub?: string | null;
  /** 0…1, as a thin bar under the text. */
  progress?: number | null;
  label: string;
  expanded?: boolean;
  onPress: () => void;
  divided?: boolean;
  /** At the row's end: its own pressables. */
  children?: ReactNode;
}) {
  const { palette } = useAppPalette();
  return (
    <View style={[styles.row, divided ? [styles.divided, { borderTopColor: palette.border }] : null]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={expanded === undefined ? undefined : { expanded }}
        onPress={onPress}
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}>
        <View style={[styles.mark, icon ? { backgroundColor: wash ?? palette.accentBg } : null]}>{icon}</View>
        <View style={styles.text}>
          <Text style={[styles.title, { color: palette.text }]} numberOfLines={2}>
            {title}
          </Text>
          {sub ? (
            <Text style={[styles.sub, { color: palette.muted }]} numberOfLines={2}>
              {sub}
            </Text>
          ) : null}
          {progress != null ? (
            <View style={[styles.track, { backgroundColor: palette.accentBg }]}>
              <View
                style={[
                  styles.fill,
                  { backgroundColor: palette.accentSolid, width: `${Math.max(0, Math.min(1, progress)) * 100}%` },
                ]}
              />
            </View>
          ) : null}
        </View>
      </Pressable>
      {children}
    </View>
  );
}

/** The ✓ at a row's end: pressed, what the row asks for is recorded. */
export function DayTick({
  ink,
  label,
  hint,
  onPress,
  onLongPress,
}: {
  ink: string;
  label: string;
  hint?: string;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      hitSlop={6}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.tick, { borderColor: ink }, pressed && styles.pressed]}>
      <CheckIcon color={ink} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.md,
  },
  divided: { borderTopWidth: StyleSheet.hairlineWidth },
  body: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  mark: { width: 36, height: 36, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  sub: { fontSize: TYPE.footnote.fontSize, marginTop: 1, fontVariant: ['tabular-nums'] },
  track: { height: 3, borderRadius: 2, marginTop: SPACING.xs + 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  tick: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
});

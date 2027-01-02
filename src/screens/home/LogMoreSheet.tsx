/**
 * What can be logged with a prayer, on one card (`useLogMore.ts`).
 *
 * Drawn as `LogPassedPrayerSheet` is: one card, its rows divided by an inset
 * hairline, nothing boxed inside a box. Each row is a check that says what is
 * recorded and changes it; the one filled button is what is most likely
 * wanted next ("Log Dhuhr + Sunnah"), so the common case is a hold and a
 * press. Nothing on it has to be saved.
 */
import { memo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip } from '../../components/ui/Chip';
import { RowDivider } from '../../components/ui/Group';
import { useAppPalette } from '../../hooks/useAppPalette';
import { keyUnder } from '../../i18n/textKey';
import { useBookPaneInset } from '../../native/FoldPosture';
import { useWindowSize } from '../../responsive/windowSize';
import { cardEdgeStyle } from '../../theme/chrome';
import { CheckIcon } from '../../theme/icons';
import { tabularNumeralStyle } from '../../theme/textScale';
import { LAYOUT, RADIUS, SPACING } from '../../theme/tokens';
import { TYPE, typeStyle } from '../../theme/typography';
import type { LogMoreActions, Next } from './useLogMore';

type Props = { actions: LogMoreActions; day: string };

function LogMoreSheetImpl({ actions, day }: Props) {
  const { more, close, mark, setOwnSunnah, toggleDuha, toggleWitr, setQiyam, toggleFast, logNext } = actions;
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const bookInset = useBookPaneInset(SPACING.xxl);
  const { height } = useWindowSize();
  const prayer = more ? t(`prayer.${more.prayer}`) : '';
  const s = more?.state;
  const nameOf = (n: Next): string =>
    n === 'prayer'
      ? prayer
      : n === 'sunnah'
        ? // Both occasions, where there are two: one of them is a press on the row above.
          more && more.sunnahOf > 1
          ? `${t('sunnah.short')} ${t('sunnah.ofTotalShort', { done: more.sunnahOf, total: more.sunnahOf })}`
          : t('sunnah.short')
        : n === 'duha' ? t('sunnah.duha') : t('sunnah.witr');
  // What a congregation can be said of: a prayer prayed, or about to be logged as prayed now.
  const canSay = !!more && (s?.fard != null ? s.fard !== 'missed' : more.phase === 'in-window');
  const prayerComes = !!more && (more.phase !== 'not-yet' || s?.fard != null);

  return (
    <Modal visible={more != null} transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
      <Pressable accessible={false} style={[styles.scrim, bookInset, { backgroundColor: palette.overlay }]} onPress={close}>
        <Pressable
          accessible={false}
          accessibilityLabel={`${prayer} · ${day}`}
          style={[styles.sheet, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}
          onPress={() => {}}>
          {more && s ? (
            <>
              <View style={styles.head}>
                <Text style={[typeStyle('label'), { color: palette.muted }]} numberOfLines={1}>
                  {day}
                </Text>
                <Text style={[styles.title, { color: palette.text }]} numberOfLines={1} accessibilityRole="header">
                  {prayer}
                </Text>
              </View>
              <ScrollView style={{ maxHeight: Math.round(height * 0.6) }} bounces={false}>
                {prayerComes ? (
                  more.answers.length ? (
                    <View style={styles.block}>
                      <View style={styles.chips}>
                        {more.answers.map(status => (
                          <Chip
                            key={status}
                            grow
                            fit
                            half={more.answers.length > 2}
                            compact
                            label={t(keyUnder('journal.statusShort', status))}
                            accessibilityLabel={t(keyUnder('journal.status', status))}
                            selected={s.fard === status}
                            onPress={() => mark({ status: s.fard === status ? null : status })}
                          />
                        ))}
                      </View>
                    </View>
                  ) : (
                    <Row
                      label={prayer}
                      on={s.fard != null}
                      onPress={() => mark({ status: s.fard != null ? null : 'on-time' })}
                    />
                  )
                ) : null}
                {prayerComes ? (
                  <>
                    <RowDivider inset={LAYOUT.gutter} />
                    <Row
                      label={t('moments.congregation')}
                      on={s.congregation}
                      disabled={!canSay}
                      onPress={() =>
                        mark(s.fard == null ? { status: 'on-time', congregation: true } : { congregation: !s.congregation })
                      }
                    />
                  </>
                ) : null}
                {more.sunnahOf === 1 ? (
                  <>
                    <RowDivider inset={LAYOUT.gutter} />
                    <Row label={t('sunnah.short')} on={s.sunnah > 0} onPress={() => setOwnSunnah(s.sunnah > 0 ? 0 : 1)} />
                  </>
                ) : more.sunnahOf > 1 ? (
                  <>
                    <RowDivider inset={LAYOUT.gutter} />
                    <View style={styles.line}>
                      <Text style={[typeStyle('headline'), styles.label, { color: palette.text }]}>{t('sunnah.short')}</Text>
                      {Array.from({ length: more.sunnahOf }, (_, i) => i + 1).map(n => (
                        <Chip
                          key={n}
                          compact
                          label={t('sunnah.ofTotalShort', { done: n, total: more.sunnahOf })}
                          accessibilityLabel={t('sunnah.a11yCount', { prayer, done: n, total: more.sunnahOf })}
                          selected={s.sunnah === n}
                          onPress={() => setOwnSunnah(s.sunnah === n ? 0 : n)}
                        />
                      ))}
                    </View>
                  </>
                ) : null}
                {more.duha ? (
                  <>
                    <RowDivider inset={LAYOUT.gutter} />
                    <Row label={t('sunnah.duha')} on={s.duha} onPress={toggleDuha} />
                  </>
                ) : null}
                {more.night ? (
                  <>
                    <RowDivider inset={LAYOUT.gutter} />
                    <Row label={t('sunnah.witr')} on={s.witr} onPress={toggleWitr} />
                    <RowDivider inset={LAYOUT.gutter} />
                    <View style={styles.line}>
                      <Text style={[typeStyle('headline'), styles.label, { color: palette.text }]}>{t('sunnah.qiyam')}</Text>
                      {s.qiyam > 0 ? (
                        <Step sign="−" label={t('moments.qiyamLess')} onPress={() => setQiyam(s.qiyam - 1)} />
                      ) : null}
                      <Text
                        style={[styles.count, tabularNumeralStyle, { color: palette.text }]}
                        accessibilityLabel={`${t('sunnah.qiyamCountA11y')}: ${s.qiyam}`}>
                        {s.qiyam}
                      </Text>
                      <Step sign="+" label={t('sunnah.addQiyam')} onPress={() => setQiyam(s.qiyam + 1)} />
                    </View>
                  </>
                ) : null}
                {more.fast ? (
                  <>
                    {prayerComes ? <RowDivider inset={LAYOUT.gutter} /> : null}
                    <Row label={t('moments.fastToday')} on={s.fast != null} onPress={toggleFast} />
                  </>
                ) : null}
              </ScrollView>
              <RowDivider inset={0} />
              <View style={styles.foot}>
                <Pressable
                  accessibilityRole="button"
                  onPress={close}
                  style={({ pressed }) => [styles.button, !more.next.length && styles.main, pressed && { backgroundColor: palette.controlBg }]}>
                  <Text style={[typeStyle('headline'), { color: palette.muted }]}>{t('common.done')}</Text>
                </Pressable>
                {more.next.length ? (
                  <Pressable
                    accessibilityRole="button"
                    testID="log-more-next"
                    onPress={logNext}
                    style={({ pressed }) => [styles.button, styles.main, { backgroundColor: palette.accentSolid }, pressed && styles.pressed]}>
                    <Text style={[typeStyle('headline'), styles.mainText, { color: palette.onAccent }]} numberOfLines={2}>
                      {t('moments.log', { what: more.next.map(nameOf).join(' + '), interpolation: { escapeValue: false } })}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export const LogMoreSheet = memo(LogMoreSheetImpl);

/** A line of the record: its name, and the check that says and changes it. */
function Row({ label, on, disabled = false, onPress }: { label: string; on: boolean; disabled?: boolean; onPress: () => void }) {
  const { palette } = useAppPalette();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.line, pressed && { backgroundColor: palette.controlBg }, disabled && styles.disabled]}>
      <Text style={[typeStyle('headline'), styles.label, { color: palette.text }]}>{label}</Text>
      <View style={[styles.ring, { borderColor: on ? palette.accentSolid : palette.muted }, on ? { backgroundColor: palette.accentSolid } : styles.open]}>
        {on ? <CheckIcon size={15} color={palette.onAccent} /> : null}
      </View>
    </Pressable>
  );
}

function Step({ sign, label, onPress }: { sign: string; label: string; onPress: () => void }) {
  const { palette } = useAppPalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.step, { backgroundColor: palette.controlBg }, pressed && styles.pressed]}>
      <Text style={[styles.sign, { color: palette.text }]}>{sign}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xxl },
  sheet: { width: '100%', maxWidth: 360, borderRadius: RADIUS.xl, overflow: 'hidden' },
  head: { paddingHorizontal: LAYOUT.gutter, paddingTop: SPACING.lg, paddingBottom: SPACING.sm, gap: 2 },
  title: { fontSize: TYPE.title3.fontSize, fontWeight: '500' },
  block: { paddingHorizontal: LAYOUT.gutter, paddingBottom: SPACING.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: LAYOUT.gutter,
    minHeight: SPACING.xxxl,
  },
  label: { flex: 1 },
  ring: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  open: { opacity: 0.55 },
  disabled: { opacity: 0.4 },
  count: { minWidth: 20, textAlign: 'center', fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  step: { width: 30, height: 30, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center' },
  sign: { fontSize: TYPE.body.fontSize, fontWeight: '500', lineHeight: 20 },
  foot: { flexDirection: 'row', padding: SPACING.sm, gap: SPACING.sm },
  button: {
    minHeight: SPACING.xxxl - 4,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: { flex: 1 },
  mainText: { textAlign: 'center' },
  pressed: { opacity: 0.7 },
});

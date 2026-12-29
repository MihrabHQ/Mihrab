/**
 * Everything on the Log page that is not the log — behind one ⋯.
 *
 * The page used to carry, below the day being logged: a group of three
 * actions (fill in earlier days, fill three months, reset), a card with
 * the end-of-day reminder switch, and a pointer to set sync up — and,
 * above the prayers, a "Mark all on time" button on a line of its own. Each was
 * worth having and none was worth a screen-height of scrolling past on
 * every visit, because the visit is "log Maghrib" and takes one tap. The
 * page is one screen now, like Today: the graph, the day, and this
 * button. Everything that was under the day is under here.
 *
 * Rows, not a menu of words: the same Group/Row idiom the settings pages
 * use, so the danger tone on Reset and the switch on the reminder look
 * the way they look everywhere else in the app.
 *
 * Excused days (docs/ramadan-excused-plan.md §4.6, T13) live here, and
 * only here: the opt-in, and — only while it is on — starting and ending a
 * period ("Excused from now", "Started earlier…"; or "Excused since …",
 * "End", "Ended earlier…"), the periods, this device only and the
 * check-in. They were a row on the Log page above the prayers; the page
 * carries only the "Excused" beside an excused prayer's time now. The
 * actions are handed back to the Log, which owns the pickers, as the fills
 * are.
 *
 * THE SHEET SCROLLS. With excused days on it is taller than a phone, and
 * the card used to grow past the top of the screen with nothing to scroll:
 * the title and the first rows could not be reached. The card is capped
 * (`maxHeightRatio`), the title stays put, the rows scroll under it, and
 * Close is pinned at the foot — ChangelogSheet's shape.
 */
import { hasFolderPicker } from '../../sync/folderAccess';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { Group, Row } from '../../components/ui';
import { useAppPalette } from '../../hooks/useAppPalette';
import { ResponsiveModal } from '../../responsive/ResponsiveModal';
import { useBreakpoint } from '../../responsive/breakpoints';
import { listPeers } from '../../sync/peers';
import { reportForRound } from '../../sync/roundReport';
import { runSyncNow, syncIsReady } from '../../sync/runSync';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE, typeStyle } from '../../theme/typography';
import { useSyncDialog } from '../sync/useSyncDialog';
import { StripLegend } from '../../practice/PracticeStrip';
import { solidColor } from '../../theme/appPalette';
import type { ExcusedPeriod } from '../../excused/excused';
import { scopeLabel, slotLabel } from './slotLabel';
import { MoreIcon } from '../../theme/icons';
import { useDateTimeLabel } from '../../hooks/useDateTimeLabel';

export type ExcusedOptions = {
  enabled: boolean;
  thisDeviceOnly: boolean;
  /** No adhan or reminder for an excused prayer (`ExcusedStore.pauseAlerts`). */
  pauseAlerts: boolean;
  checkInDays: number;
  /** The period that is on, or null. */
  openPeriod: ExcusedPeriod | null;
  /** The other live periods, newest first. */
  periods: ExcusedPeriod[];
  onStartNow: () => void;
  onStartEarlier: () => void;
  onEndNow: () => void;
  onEndEarlier: () => void;
  onEnabled: (on: boolean) => void;
  onThisDeviceOnly: (on: boolean) => void;
  onPauseAlerts: (on: boolean) => void;
  onCheckIn: () => void;
  onEdit: (id: string) => void;
  onAdd: () => void;
};

export function LogOptionsSheet({
  visible,
  onClose,
  disabled,
  onMarkAllOnTime,
  onBackfill,
  onMonthFill,
  onReset,
  showExcusedKey = false,
  excused,
  reminderOn,
  onReminderChange,
}: {
  visible: boolean;
  onClose: () => void;
  /** While a fill is running, or before the log has loaded. */
  disabled: boolean;
  onMarkAllOnTime: () => void;
  onBackfill: () => void;
  onMonthFill: () => void;
  onReset: () => void;
  /** The key names the excused mark only once the feature is on (§4.6). */
  showExcusedKey?: boolean;
  /** Excused days; absent leaves the section out. */
  excused?: ExcusedOptions;
  reminderOn: boolean;
  onReminderChange: (on: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const when = useDateTimeLabel();
  const { palette } = useAppPalette();
  const navigation = useNavigation();
  const switchColours = {
    trackColor: { true: palette.accentSolid, false: solidColor(palette, 'border') },
    thumbColor: '#ffffff', // tokens-ok-line: a Switch thumb stays light in both states so it reads against an accent track
  };
  const { tell, dialog } = useSyncDialog();
  const insets = useSafeAreaInsets();
  const wide = useBreakpoint() !== 'compact';
  const [syncReady, setSyncReady] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // On iOS / iPadOS / Mac Catalyst, UIKit rejects or deadlocks a second
  // <Modal> or native push started while this <Modal> is still presented or
  // mid-dismissal, freezing touches on the Log tab. Queue follow-up actions
  // (navigation, confirmations, sync reports) until `onDismiss` fires.
  const visibleRef = useRef(visible);
  const dismissingRef = useRef(false);
  const pendingActionRef = useRef<(() => void) | null>(null);
  visibleRef.current = visible;

  useEffect(() => {
    if (visible) {
      dismissingRef.current = false;
      pendingActionRef.current = null;
    }
  }, [visible]);

  const handleDismiss = useCallback(() => {
    dismissingRef.current = false;
    const run = pendingActionRef.current;
    pendingActionRef.current = null;
    run?.();
  }, []);

  const runAfterClose = useCallback(
    (action: () => void) => {
      if (Platform.OS === 'ios') {
        if (visibleRef.current || dismissingRef.current) {
          pendingActionRef.current = action;
          if (!dismissingRef.current && visibleRef.current) {
            dismissingRef.current = true;
            onClose();
          }
          return;
        }
        action();
        return;
      }
      if (visibleRef.current) onClose();
      action();
    },
    [onClose],
  );

  // Re-checked on focus, as the header button was: someone who sets sync
  // up and comes back should find "Sync now" here, not "Set up sync".
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void (async () => {
        const can = await syncIsReady();
        if (alive) setSyncReady(can);
      })();
      return () => {
        alive = false;
      };
    }, []),
  );

  const syncNow = useCallback(() => {
    if (syncing) return;
    // Dismiss the options sheet before presenting the sync report dialog so
    // two native <Modal>s are never presented at the same time on UIKit.
    if (Platform.OS === 'ios' && visibleRef.current) {
      dismissingRef.current = true;
      onClose();
    }
    void (async () => {
      setSyncing(true);
      try {
        const result = await runSyncNow();
        const report = reportForRound(result, await listPeers(), {
          unnamedDevice: t('sync.unnamedDevice'),
          formatWhen: when,
        });
        runAfterClose(() => tell(t(report.title), t(report.body, { defaultValue: report.body, ...report.vars })));
      } finally {
        setSyncing(false);
      }
    })();
  }, [onClose, runAfterClose, syncing, t, tell, when]);

  // Close first, then act: the confirmations these open are sheets of
  // their own, and two sheets at once is one too many.
  const then = (action: () => void) => () => {
    runAfterClose(action);
  };

  return (
    <>
      <ResponsiveModal
        visible={visible}
        onClose={onClose}
        onDismiss={handleDismiss}
        bare
        maxHeightRatio={MAX_HEIGHT_RATIO}
        closeLabel={t('common.close', 'Close')}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={[typeStyle('title3'), { color: palette.text }]}>
              {t('log.options', 'Options')}
            </Text>
          </View>
          <ScrollView
            testID="log-options-scroll"
            style={styles.scroll}
            contentContainerStyle={styles.scrollBody}>
            <Group>
              <Row
                tone="accent"
                title={t('log.markAllOnTime', 'Mark all on time')}
                onPress={then(onMarkAllOnTime)}
              />
              <Row
                tone="accent"
                title={t('log.backfillAction', 'Fill in earlier days')}
                onPress={disabled ? undefined : then(onBackfill)}
                quiet={disabled}
              />
              <Row
                tone="accent"
                title={t('log.fillMonthsAction', 'Fill the past three months')}
                onPress={disabled ? undefined : then(onMonthFill)}
                quiet={disabled}
              />
              <Row
                tone="danger"
                title={t('log.resetAction', 'Reset the prayer log')}
                onPress={disabled ? undefined : then(onReset)}
                quiet={disabled}
              />
            </Group>
            {/* Excused days next: with the feature on, starting and ending a
                period are the rows here used most after the fills. */}
            {excused ? (
              <Group>
                <Row
                  title={t('excused.optIn', 'Excused days')}
                  subtitle={t('excused.optInHelp')}
                  trailing={
                    <Switch
                      testID="excused-opt-in"
                      accessibilityLabel={t('excused.optIn', 'Excused days')}
                      value={excused.enabled}
                      {...switchColours}
                      onValueChange={excused.onEnabled}
                    />
                  }
                />
                {excused.enabled ? (
                  <>
                    {excused.openPeriod ? (
                      <>
                        {/* The period that is on: tap to change its start or remove it. */}
                        <Row
                          testID="excused-on"
                          title={t('excused.since', {
                            when: slotLabel(excused.openPeriod.from, t as never, i18n.language),
                            defaultValue: 'Excused since {{when}}',
                          })}
                          subtitle={excused.openPeriod.scope ? scopeLabel(excused.openPeriod.scope, t as never) : undefined}
                          onPress={then(() => excused.onEdit(excused.openPeriod!.id))}
                        />
                        <Row
                          testID="excused-end-now"
                          tone="accent"
                          title={t('excused.end', 'End')}
                          onPress={then(excused.onEndNow)}
                        />
                        <Row
                          testID="excused-end-earlier"
                          tone="accent"
                          title={t('excused.endedEarlier', 'Ended earlier…')}
                          onPress={then(excused.onEndEarlier)}
                        />
                      </>
                    ) : (
                      <>
                        <Row
                          testID="excused-start-now"
                          tone="accent"
                          title={t('excused.fromNow', 'Excused from now')}
                          onPress={then(excused.onStartNow)}
                        />
                        <Row
                          testID="excused-start-earlier"
                          tone="accent"
                          title={t('excused.startedEarlier', 'Started earlier…')}
                          onPress={then(excused.onStartEarlier)}
                        />
                      </>
                    )}
                    {excused.periods.map(p => (
                      <Row
                        key={p.id}
                        title={
                          p.to
                            ? t('excused.periodRange', {
                                from: slotLabel(p.from, t as never, i18n.language),
                                to: slotLabel(p.to, t as never, i18n.language),
                                defaultValue: '{{from}} – {{to}}',
                              })
                            : t('excused.periodOpen', {
                                from: slotLabel(p.from, t as never, i18n.language),
                                defaultValue: '{{from}} – now',
                              })
                        }
                        // Answered in Ramadan: what it excuses there.
                        subtitle={p.scope ? scopeLabel(p.scope, t as never) : undefined}
                        onPress={then(() => excused.onEdit(p.id))}
                      />
                    ))}
                    <Row tone="accent" title={t('excused.addPast', 'Add a past period')} onPress={then(excused.onAdd)} />
                    <Row
                      testID="excused-pause-alerts"
                      title={t('excused.pauseAlerts', 'Pause prayer alerts while excused')}
                      subtitle={t('excused.pauseAlertsHelp')}
                      trailing={
                        <Switch
                          value={excused.pauseAlerts}
                          {...switchColours}
                          onValueChange={excused.onPauseAlerts}
                          accessibilityLabel={t('excused.pauseAlerts', 'Pause prayer alerts while excused')}
                        />
                      }
                    />
                    <Row
                      title={t('excused.thisDeviceOnly', 'Keep on this device only')}
                      subtitle={t('excused.thisDeviceOnlyHelp')}
                      trailing={
                        <Switch accessibilityLabel={t('excused.thisDeviceOnly', 'Keep on this device only')} value={excused.thisDeviceOnly} {...switchColours} onValueChange={excused.onThisDeviceOnly} />
                      }
                    />
                    <Row
                      title={t('excused.checkIn', 'Days before the check-in')}
                      subtitle={t('excused.checkInHelp')}
                      trailing={
                        <Text style={[typeStyle('callout'), { color: palette.accent }]}>
                          {excused.checkInDays > 0 ? String(excused.checkInDays) : t('excused.checkInNever', 'Never')}
                        </Text>
                      }
                      onPress={then(excused.onCheckIn)}
                    />
                  </>
                ) : null}
              </Group>
            ) : null}
            <Group>
              <Row
                title={t('settings.endOfDayLog')}
                subtitle={t('settings.endOfDayLogHelp')}
                trailing={
                  <Switch
                    accessibilityLabel={t('settings.endOfDayLog')}
                    value={reminderOn}
                    trackColor={{ true: palette.accentSolid, false: solidColor(palette, 'border') }}
                    thumbColor="#ffffff" // tokens-ok-line: a Switch thumb stays light in both states so it reads against an accent track
                    onValueChange={onReminderChange}
                  />
                }
              />
              {!hasFolderPicker() ? null : syncReady ? (
                <Row
                  tone="accent"
                  title={t('sync.syncNow')}
                  onPress={syncing ? undefined : syncNow}
                  quiet={syncing}
                  trailing={
                    syncing ? (
                      <ActivityIndicator size="small" color={String(palette.accentSolid)} />
                    ) : undefined
                  }
                />
              ) : (
                <Row
                  tone="accent"
                  title={t('log.setUpSync', 'Set up sync')}
                  subtitle={t('sync.hint.logBody')}
                  onPress={then(() => navigation.navigate('SettingsDevices' as never))}
                />
              )}
            </Group>
            {/* What the graph's squares mean — it lived under the graph. */}
            <View style={styles.legend}>
              <Text style={[typeStyle('footnote'), styles.legendTitle, { color: palette.muted }]}>
                {t('log.legendTitle', 'What the graph shows')}
              </Text>
              <StripLegend showExcused={showExcusedKey} />
            </View>
          </ScrollView>
          {/* Pinned, so the way out is never below the fold. */}
          <View style={[styles.footer, { paddingBottom: (wide ? 0 : insets.bottom) + SPACING.lg }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close', 'Close')}
              onPress={onClose}
              style={[styles.close, { backgroundColor: palette.accentBg }]}>
              <Text style={[typeStyle('headline'), { color: palette.accentSolid }]}>
                {t('common.close', 'Close')}
              </Text>
            </Pressable>
          </View>
        </View>
      </ResponsiveModal>
      {dialog}
    </>
  );
}

/** The ⋯ that opens it. */
export function LogOptionsButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('log.options', 'Options')}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.more,
        { backgroundColor: palette.controlBg },
        pressed && styles.pressed,
      ]}>
      <MoreIcon size={17} color={palette.text} />
    </Pressable>
  );
}

/** As tall as a phone allows, short of covering the whole screen. */
const MAX_HEIGHT_RATIO = 0.88;

const styles = StyleSheet.create({
  // `flexShrink` lets the scroll view take what the cap leaves it.
  sheet: { flexShrink: 1 },
  header: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.lg, paddingBottom: SPACING.sm },
  scroll: { flexShrink: 1 },
  scrollBody: { gap: SPACING.md, paddingHorizontal: SPACING.lg, paddingBottom: SPACING.md },
  footer: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm },
  legend: { gap: SPACING.sm, paddingHorizontal: SPACING.xs },
  legendTitle: { fontWeight: '400' },
  close: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: RADIUS.md,
  },
  more: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  moreGlyph: { fontSize: TYPE.title3.fontSize, fontWeight: '500', lineHeight: 22 },
});

import { memo, useEffect, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLiveActivitySettings, usePrayerSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { isMacCatalyst } from '../../responsive/breakpoints';
import { liveActivityCanWait, liveActivityHere } from '../../liveActivity/liveActivityHere';
import {
  SettingsBlock,
  SettingsGroup,
  SettingsLinkRow,
  SettingsToggleRow,
} from './SettingsGroup';
import { sharedSettingsStyles as s } from './sharedStyles';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { HelpText } from '../../components/ui/InfoSheet';
import {
  liveUpdateBlock,
  openLiveUpdateSettings,
  type LiveUpdateBlock,
} from '../../native/MihrabLiveActivity';
import {
  LIVE_ACTIVITY_DESIGNS,
  liveActivityDesignSupport,
  type LiveActivityDesign,
  type LiveActivityRenderer,
} from '../../settings/liveActivityDesign';
import type { TextKey } from '../../i18n/textKey';

// tokens-ok: the previews are miniatures of a system notification, drawn at a third of its size
type LADesign = LiveActivityDesign;

/**
 * A miniature of the card the phone WILL draw — per design and per native
 * builder, from the same source as the builder (see liveActivityDesign.ts).
 *
 * ── WHAT IS DRAWN, AND WHY IT LOOKS LIKE THIS ─────────────────────────
 *
 * Every card on API 36+ is a standard notification template: a header
 * line (app icon, app name, the sub-text, and — where the builder asks for
 * it — the platform's own chronometer counting down at the right), a title,
 * and a body. The previews used to sketch a generic "bar with seven equal
 * segments" and a big countdown that no Android version renders; these
 * follow the builders:
 *
 *   timeline  (36/37)  title = prayer name; body = ProgressStyle bar over
 *                      the NEXT THREE events, segments sized by the time
 *                      between them, filled to now; chronometer in header;
 *                      sub-text = the prayer's clock time.
 *   markers   (36/37)  the same bar with a point at each event and a
 *                      tracker icon at now.
 *   countdown (36)     title = the countdown at minute resolution ("2:18"),
 *                      text = "Maghrib · 22:12", plain progress bar; the
 *                      chronometer also ticks in the header.
 *   countdown (37)     MetricStyle: title = prayer name; a metric row
 *                      "At 22:12 | In 2:18:42" the system ticks; no header
 *                      chronometer.
 *   legacy    (<36)    one card regardless of design: "Maghrib · 22:12" with
 *                      "↓ 2h 18m | 52%" and a plain bar.
 */
function DesignPreview({
  design,
  renderer,
  accent,
  text,
  muted,
  surface,
}: {
  design: LADesign;
  renderer: LiveActivityRenderer;
  accent: string;
  text: string;
  muted: string;
  surface: string;
}) {
  const header = (chronometer: boolean, subText?: string) => (
    <View style={styles.pvHeader}>
      <View style={[styles.pvAppIcon, { backgroundColor: accent }]} />
      <Text style={[styles.pvHeaderText, { color: muted }]} numberOfLines={1}>
        {subText ? `Mihrab · ${subText}` : 'Mihrab'}
      </Text>
      {chronometer ? (
        <Text
          style={[styles.pvHeaderText, styles.pvChrono, { color: muted }]}
          numberOfLines={1}>
          2:18:42
        </Text>
      ) : null}
    </View>
  );

  if (renderer === 'legacy') {
    return (
      <View style={[styles.preview, { backgroundColor: surface }]}>
        {header(false)}
        <View style={styles.pvRow}>
          <Text style={[styles.pvTitle, { color: text }]}>Maghrib · 22:12</Text>
          <Text style={[styles.pvSmall, { color: muted }]}>↓ 2h 18m | 52%</Text>
        </View>
        <PlainBar accent={accent} muted={muted} pct={0.52} />
      </View>
    );
  }

  if (design === 'countdown') {
    if (renderer === 'android17') {
      return (
        <View style={[styles.preview, { backgroundColor: surface }]}>
          {header(false)}
          <Text style={[styles.pvTitle, { color: text }]}>Maghrib</Text>
          <View style={styles.pvMetrics}>
            <View style={styles.pvMetric}>
              <Text style={[styles.pvSmall, { color: muted }]}>At</Text>
              {/* A miniature, drawn to its own scale: with the system's
                  font size raised the time outgrew its half of the card and
                  Android's fit left it cut ("22:1"). */}
              <Text
                style={[styles.pvMetricValue, { color: text }]}
                numberOfLines={1}
                allowFontScaling={false}
                adjustsFontSizeToFit
                minimumFontScale={0.6}>
                22:12
              </Text>
            </View>
            <View style={[styles.pvMetricDivider, { backgroundColor: muted }]} />
            <View style={styles.pvMetric}>
              <Text style={[styles.pvSmall, { color: muted }]}>In</Text>
              {/* The card is a third of a settings row wide; a seven-digit
                  countdown at footnote size ran out of it. Fit, not clip. */}
              <Text
                style={[styles.pvMetricValue, { color: accent }]}
                numberOfLines={1}
                allowFontScaling={false}
                adjustsFontSizeToFit
                minimumFontScale={0.6}>
                2:18:42
              </Text>
            </View>
          </View>
        </View>
      );
    }
    return (
      <View style={[styles.preview, { backgroundColor: surface }]}>
        {header(true)}
        <Text
          style={[styles.pvBig, { color: text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}>
          2:18
        </Text>
        <Text style={[styles.pvSmall, { color: muted }]}>Maghrib · 22:12</Text>
        <PlainBar accent={accent} muted={muted} pct={0.52} />
      </View>
    );
  }

  // timeline / markers: the next three events, sized by the time between
  // them — Maghrib in 2h 18m, then Isha, then tomorrow's Fajr.
  const segments = [0.35, 0.25, 0.4];
  const filled = 0.2; // of the whole bar: part-way through the first gap
  return (
    <View style={[styles.preview, { backgroundColor: surface }]}>
      {header(true, '22:12')}
      <Text style={[styles.pvTitle, { color: text }]}>Maghrib</Text>
      <View style={styles.pvBarRow}>
        {segments.map((w, i) => (
          <View key={i} style={[styles.pvSeg, { flex: w }]}>
            <View style={[styles.pvSegTrack, { backgroundColor: muted }]} />
            {i === 0 ? (
              <View
                style={[
                  styles.pvSegFill,
                  { backgroundColor: accent, width: `${(filled / w) * 100}%` },
                ]}
              />
            ) : null}
            {design === 'markers' ? (
              <View style={[styles.pvPoint, { backgroundColor: i === 0 ? accent : muted }]} />
            ) : null}
          </View>
        ))}
        {design === 'markers' ? (
          <View
            style={[
              styles.pvTracker,
              { left: `${filled * 100}%`, backgroundColor: accent },
            ]}
          />
        ) : null}
      </View>
    </View>
  );
}

function PlainBar({ accent, muted, pct }: { accent: string; muted: string; pct: number }) {
  return (
    <View style={[styles.pvPlain, { backgroundColor: muted }]}>
      <View style={[styles.pvPlainFill, { backgroundColor: accent, width: `${pct * 100}%` }]} />
    </View>
  );
}

/**
 * Notifications, or "Live Updates", turned off for Mihrab in the
 * system's settings (`liveUpdateBlock`): there is no card, or it is an
 * ordinary notification with no chip and nothing on the always-on
 * display — and the app had no way to say so. Asked
 * when the page opens and each time the app comes back to the front,
 * which is how the reader returns from the system page that fixes it.
 */
function useLiveUpdateBlock(enabled: boolean): LiveUpdateBlock {
  const [blocked, setBlocked] = useState<LiveUpdateBlock>(null);
  useEffect(() => {
    if (Platform.OS !== 'android' || !enabled) {
      setBlocked(null);
      return;
    }
    let live = true;
    const ask = () => {
      void liveUpdateBlock().then(b => {
        if (live) setBlocked(b);
      });
    };
    ask();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') ask();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [enabled]);
  return blocked;
}

/**
 * Live Activity card — task #128.
 *
 * Master toggle pins an ongoing notification (Android) or starts an ActivityKit
 * Live Activity (iOS). On Android the user can also pick between designs
 * (all keep the status-bar chip + always-on display) — where the phone's
 * Android can draw them. Below API 36 the native builder draws one card
 * whatever the setting says, so the picker is shown disabled with the card
 * it will actually get (`liveActivityDesignSupport`).
 *
 * Off by default — existing users see no change unless they opt in.
 */
function LiveActivityCardImpl({
  onOpenShowFromPicker,
}: {
  /** Opens the "show from" picker, which the page owns (it defers back while a sheet is up). */
  onOpenShowFromPicker: () => void;
}) {
  const { t } = useTranslation();
  const { slice: settings, update } = useLiveActivitySettings();
  const { settings: times } = usePrayerSettings('islamicMidnightEnabled', 'lastThirdEnabled', 'firstThirdEnabled');
  const nightTimes = times.islamicMidnightEnabled || times.lastThirdEnabled || times.firstThirdEnabled;
  const { palette } = useAppPalette();
  const blocked = useLiveUpdateBlock(settings.liveActivityEnabled);

  if (!liveActivityHere) return null;

  // Coerce any legacy stored value to the current options.
  const design: LADesign =
    settings.liveActivityDesign === 'countdown'
      ? 'countdown'
      : settings.liveActivityDesign === 'markers'
        ? 'markers'
        : 'timeline';

  const options: { id: LADesign; labelKey: TextKey }[] = LIVE_ACTIVITY_DESIGNS.map(id => ({
    id,
    labelKey:
      id === 'timeline'
        ? 'settings.laDesignTimeline'
        : id === 'markers'
          ? 'settings.laDesignMarkers'
          : 'settings.laDesignCountdown',
  }));
  // What this phone's Android can draw. `Platform.Version` is the API
  // level on Android; the picker is Android-only, so the iOS string never
  // reaches this.
  const support = liveActivityDesignSupport(
    typeof Platform.Version === 'number' ? Platform.Version : 0,
  );

  return (
    <SettingsGroup
      title={t('settings.liveActivity')}
      footer={
        Platform.OS === 'ios' && !isMacCatalyst
          ? t('settings.liveActivityExperimental')
          : undefined
      }>
      <SettingsToggleRow
        title={t('settings.liveActivity')}
        help={t(isMacCatalyst ? 'settings.liveActivityHelpMac' : 'settings.liveActivityHelp')}
        value={settings.liveActivityEnabled}
        onValueChange={v => update({ liveActivityEnabled: v })}
      />

      {blocked ? (
        <SettingsLinkRow
          testID="live-updates-blocked"
          title={t(blocked === 'notifications' ? 'settings.laNoNotifTitle' : 'settings.laBlockedTitle')}
          value={t('settings.laBlockedAction')}
          help={t(blocked === 'notifications' ? 'settings.laNoNotifHelp' : 'settings.laBlockedHelp')}
          onPress={() => void openLiveUpdateSettings()}
        />
      ) : null}

      {/* Design picker — Android only (the iOS Live Activity has its own,
          fixed layout). Shown when the Live Activity is enabled. */}
      {Platform.OS === 'android' && settings.liveActivityEnabled ? (
        <SettingsBlock>
          <Text style={[s.label, { color: palette.muted }]}>
            {t('settings.laDesignLabel', { defaultValue: 'Style' })}
          </Text>
          <View style={styles.optionRow}>
            {options.map(opt => {
              const enabled = support.enabled[opt.id];
              // Nothing is "selected" where nothing is drawn differently.
              const selected = enabled && design === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: !enabled }}
                  disabled={!enabled}
                  onPress={() => update({ liveActivityDesign: opt.id })}
                  style={[
                    styles.option,
                    {
                      borderColor: selected ? palette.accent : palette.border,
                      backgroundColor: selected ? palette.accentBg : 'transparent',
                      borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                    },
                    !enabled && styles.optionDisabled,
                  ]}>
                  <DesignPreview
                    design={opt.id}
                    // A disabled option shows what the design looks like on
                    // an Android that has it, so the label means something.
                    renderer={support.stylesSupported ? support.renderer : 'android16'}
                    accent={palette.accent as string}
                    text={palette.text as string}
                    muted={palette.muted as string}
                    surface={palette.bg as string}
                  />
                  <Text
                    style={[
                      styles.optionLabel,
                      { color: selected ? palette.accent : palette.text },
                    ]}>
                    {t(opt.labelKey, {
                      defaultValue:
                        opt.id === 'countdown'
                          ? 'Countdown'
                          : opt.id === 'markers'
                            ? 'Markers'
                            : 'Timeline',
                    })}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {!support.stylesSupported ? (
            <>
              {/* What this phone draws instead — one card, whatever the
                  setting says. */}
              <View style={styles.legacyWrap}>
                <DesignPreview
                  design="timeline"
                  renderer="legacy"
                  accent={palette.accent as string}
                  text={palette.text as string}
                  muted={palette.muted as string}
                  surface={palette.bg as string}
                />
              </View>
              <HelpText
                text={t('settings.laDesignNeedsAndroid16')}
                title={t('settings.laDesignLabel', { defaultValue: 'Style' })}
                color={palette.muted}
                style={styles.legacyHelp}
              />
            </>
          ) : null}
        </SettingsBlock>
      ) : null}

      {/* Lock-screen button — Android only. The card has room for two
          actions and the other one, muting the next adhan, is the one
          people reach for; someone who has decided the card belongs on
          their lock screen is carrying a button they will never press. */}
      {Platform.OS === 'android' && settings.liveActivityEnabled ? (
        <SettingsToggleRow
          title={t('settings.laLockButtonLabel', {
            defaultValue: 'Lock-screen button',
          })}
          help={t('settings.laLockButtonHelp', {
            defaultValue:
              'Show a button on the card for hiding it from the lock screen and always-on display.',
          })}
          value={settings.liveActivityLockButton === true}
          onValueChange={v => update({ liveActivityLockButton: v })}
        />
      ) : null}

      {/* The night times, where any is switched on: in the app's own table
          they are wanted, on a card with room for seven they may not be. */}
      {Platform.OS === 'ios' && settings.liveActivityEnabled && nightTimes ? (
        <SettingsToggleRow
          testID="live-activity-night-times"
          title={t('settings.additionalTimes')}
          help={t('settings.laNightTimesHelp')}
          value={settings.liveActivityShowNightTimes !== false}
          onValueChange={v => update({ liveActivityShowNightTimes: v })}
        />
      ) : null}

      {/* "Show from". A card that is up all day is a card most people stop
          seeing; this keeps it — on Android the notification, the status-bar
          chip, the lock screen and the always-on display — out of sight until
          the prayer is near. On Apple's devices where the system can bring it
          up by itself. */}
      {(Platform.OS === 'android' || liveActivityCanWait) && settings.liveActivityEnabled ? (
        <SettingsLinkRow
          title={t('settings.laShowFromLabel', { defaultValue: 'Show from' })}
          value={
            !settings.liveActivityShowBeforeMinutes
              ? t('settings.laShowFromAlways', { defaultValue: 'All day' })
              : t('settings.prePrayerReminderOption', {
                  count: settings.liveActivityShowBeforeMinutes,
                })
          }
          help={t(Platform.OS === 'ios' ? 'settings.laShowFromHelpApple' : 'settings.laShowFromHelp')}
          onPress={onOpenShowFromPicker}
        />
      ) : null}
    </SettingsGroup>
  );
}

export const LiveActivityCard = memo(LiveActivityCardImpl);

const styles = StyleSheet.create({
  optionRow: { flexDirection: 'row', gap: SPACING.md, marginTop: SPACING.sm },
  option: {
    flex: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  optionDisabled: { opacity: 0.45 },
  optionLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
  legacyWrap: { marginTop: SPACING.md },
  legacyHelp: { fontSize: TYPE.footnote.fontSize, marginTop: SPACING.sm },
  // The miniature card. Its smallest type is deliberately below the app's
  // smallest token: it is a picture of a notification at a third of its
  // size, not text to be read.
  preview: {
    width: '100%',
    minHeight: 64,
    // Nothing drawn inside a miniature may leave it, whatever the font.
    overflow: 'hidden',
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.sm,
    justifyContent: 'center',
    gap: 3,
  },
  pvHeader: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pvAppIcon: { width: 8, height: 8, borderRadius: 2 },
  pvHeaderText: { fontSize: 8, fontWeight: '400', flexShrink: 1, minWidth: 0 },
  // The chronometer keeps its digits; the app-name text is what gives way.
  pvChrono: { marginStart: 'auto', fontVariant: ['tabular-nums'], flexShrink: 0 },
  pvRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 4,
  },
  pvTitle: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  pvBig: {
    fontSize: TYPE.title2.fontSize,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    lineHeight: 24,
  },
  pvSmall: { fontSize: 9, fontWeight: '400' },
  pvMetrics: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: 2 },
  pvMetric: { gap: 1, flex: 1, minWidth: 0 },
  pvMetricValue: {
    fontSize: TYPE.footnote.fontSize,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  pvMetricDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', opacity: 0.5 },
  pvBarRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4, height: 10 },
  pvSeg: { height: 10, justifyContent: 'center' },
  pvSegTrack: { height: 4, borderRadius: 2, opacity: 0.3 },
  pvSegFill: { position: 'absolute', left: 0, height: 4, borderRadius: 2 },
  pvPoint: { position: 'absolute', right: -2, width: 5, height: 5, borderRadius: RADIUS.full },
  pvTracker: {
    position: 'absolute',
    top: 0,
    width: 10,
    height: 10,
    borderRadius: RADIUS.full,
    marginStart: -5,
  },
  pvPlain: { height: 4, borderRadius: 2, opacity: 0.6, marginTop: 4 },
  pvPlainFill: { height: 4, borderRadius: 2 },
});

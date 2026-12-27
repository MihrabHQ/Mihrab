import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHeaderHeight } from '@react-navigation/elements';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { usePrayerSettings } from '../context/PrayerSettingsContext';
import { useAppPalette } from '../hooks/useAppPalette';
import { useBreakpoint } from '../responsive/breakpoints';
import { useAndroidSubScreenBack } from '../navigation/useAndroidSubScreenBack';
import { qiblaBearingFrom } from '../utils/qibla';
import { hapticArrive } from '../polish/haptics';
import { BearingHeader } from './compass/BearingHeader';
import { CompassDial } from './compass/CompassDial';
import { SignalIndicator } from './compass/SignalIndicator';
import { StatusBanners } from './compass/StatusBanners';
import { TurnLine } from './compass/TurnLine';
import { isFacing, qiblaOffset, qiblaTurn, turnText } from './compass/turnGuide';
import { useCompassAnnouncer } from './compass/useCompassAnnouncer';
import { useCompassSensor } from './compass/useCompassSensor';
import { useIsActive } from '../hooks/useIsActive';
import { SPACING } from '../theme/tokens';
import { TYPE } from '../theme/typography';
import { useBottomInset } from '../navigation/pageBottom';

/**
 * CompassScreen orchestrator — task #10 split.
 *
 * Owns the high-level Qibla math (bearing from settings coords, and which
 * way to turn from the heading — issue #146), delegates the entire sensor lifecycle to `useCompassSensor`,
 * the screen-reader announcements to `useCompassAnnouncer`, and rendering
 * to five memoized children. The watchdog interval, AppState listener,
 * platform-specific subscription branching, signal scoring, and stability
 * smoothing all live inside `useCompassSensor` — none of that touches this
 * file any more.
 */
/** How long the reader must stay on the Qibla before the phone says so. */
const ARRIVE_DWELL_MS = 350;

export function CompassScreen() {
  // Runs to the bottom edge; the stack reserves nothing here (pageBottom.ts).
  const bottomInset = useBottomInset();
  // Subscribe to width changes so future master-detail layouts pick up
  // the new breakpoint without a forced remount. iPad/Mac (#33) baseline.
  useBreakpoint();
  const { t } = useTranslation();
  const { settings, hydrated } = usePrayerSettings('locationMode', 'lastFetchedLatitude', 'lastFetchedLongitude', 'manualLatitude', 'manualLongitude');
  const { palette } = useAppPalette();
  const headerHeight = useHeaderHeight();

  useAndroidSubScreenBack();

  const needsGpsPrime =
    settings.locationMode === 'automatic' &&
    (settings.lastFetchedLatitude == null ||
      settings.lastFetchedLongitude == null);

  const lat =
    settings.locationMode === 'automatic'
      ? settings.lastFetchedLatitude ?? settings.manualLatitude
      : settings.manualLatitude;
  const lng =
    settings.locationMode === 'automatic'
      ? settings.lastFetchedLongitude ?? settings.manualLongitude
      : settings.manualLongitude;

  const qibla = useMemo(() => qiblaBearingFrom(lat, lng), [lat, lng]);

  // Focus AND foreground, not just "the screen is set up".
  //
  // This used to be `hydrated && !needsGpsPrime`, with no gate on either —
  // so opening the compass once left the magnetometer subscribed at 10 Hz
  // and a 600 ms watchdog running for the life of the process: in a pocket,
  // overnight, on a tab the user had walked away from hours ago. The hook
  // tears everything down when this goes false and rebuilds it when the user
  // comes back, which is the same path a cold open already takes
  // (docs/design/background-power.md).
  const compassActive = useIsActive();
  const sensorEnabled = hydrated && !needsGpsPrime && compassActive;
  const { heading, mode, signalStrength, signalQuality, stability } =
    // The coordinates are the hook's, not just the bearing's: Android
    // reads MAGNETIC north and needs them to look up the local
    // declination, or the needle would be off by it everywhere.
    useCompassSensor(sensorEnabled, lat, lng);

  // Which way to turn, and whether the reader has arrived (#146). `facing`
  // is state because arriving and leaving happen at different angles
  // (turnGuide.ts): it is derived from the reading and from what it was.
  const live = mode === 'live';
  const offset = qiblaOffset(heading, qibla);
  const [facing, setFacing] = useState(false);
  const facingNow = live && isFacing(facing, offset);
  if (facingNow !== facing) setFacing(facingNow);
  // By the whole degree: the words change that often, and no oftener.
  const wholeOffset = Math.round(offset);
  const turn = useMemo(
    () => qiblaTurn(wholeOffset, facingNow),
    [wholeOffset, facingNow],
  );
  const turnLabel = turnText(t, turn);

  // One short knock on arriving — after a moment, so that sweeping past the
  // Qibla on the way round is not an arrival, and never on a reading the
  // screen is already saying it does not trust.
  const trusted = signalQuality !== 'very_weak';
  useEffect(() => {
    if (!facingNow || !trusted) return undefined;
    const id = setTimeout(() => {
      void hapticArrive();
    }, ARRIVE_DWELL_MS);
    return () => clearTimeout(id);
  }, [facingNow, trusted]);

  useCompassAnnouncer({ mode, turn, signalQuality });

  if (!hydrated) {
    return (
      <View
        style={[
          styles.centered,
          { backgroundColor: palette.bg, paddingTop: Platform.OS === 'ios' ? headerHeight : 0 },
        ]}>
        <Text style={{ color: palette.muted }}>{t('common.loading')}</Text>
      </View>
    );
  }

  if (needsGpsPrime) {
    return (
      <View
        style={[
          styles.centered,
          styles.pad,
          { backgroundColor: palette.bg, paddingTop: Platform.OS === 'ios' ? headerHeight : 0 },
        ]}>
        <Text style={[styles.title, { color: palette.text }]}>
          {t('compass.needLocationTitle')}
        </Text>
        <Text style={[styles.body, { color: palette.muted }]}>
          {t('compass.needLocationBody')}
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: palette.bg,
          paddingTop: Platform.OS === 'ios' ? headerHeight : 0,
          paddingBottom: SPACING.xl + bottomInset,
        },
      ]}>
      <BearingHeader qiblaDeg={qibla} />

      <CompassDial
        mode={mode}
        heading={heading}
        qiblaDeg={qibla}
        facing={facingNow}
        turnLabel={turnLabel}
        signalStrength={signalStrength}
      />

      {live ? <TurnLine text={turnLabel} facing={facingNow} /> : null}

      <SignalIndicator mode={mode} signalStrength={signalStrength} />

      <StatusBanners
        mode={mode}
        signalQuality={signalQuality}
        stability={stability}
        signalStrength={signalStrength}
        bearing={qibla}
      />

      {mode === 'checking' ? (
        <Text style={[styles.checkingHint, { color: palette.muted }]}>
          {Platform.OS === 'ios'
            ? t('compass.checkingCompassWithPrompt')
            : t('compass.checkingCompass')}
        </Text>
      ) : null}

      {live ? (
        <Text style={[styles.hint, { color: palette.muted }]}>
          {t('compass.hint')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: SPACING.xl, paddingTop: SPACING.lg },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  pad: { padding: SPACING.xl },
  title: {
    fontSize: TYPE.title2.fontSize,
    fontWeight: '400',
    marginBottom: SPACING.sm,
    textAlign: 'center',
  },
  body: { fontSize: TYPE.callout.fontSize, lineHeight: 22, textAlign: 'center' },
  checkingHint: { fontSize: TYPE.callout.fontSize, textAlign: 'center', marginTop: SPACING.md },
  hint: { fontSize: TYPE.callout.fontSize, lineHeight: 20, textAlign: 'center', marginTop: SPACING.lg },
});

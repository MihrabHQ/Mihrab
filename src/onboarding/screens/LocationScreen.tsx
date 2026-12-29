/**
 * Screen 2 — where you are.
 *
 * Substance unchanged from the old step: the whole `LocationSetup` widget
 * embedded, GPS or city search or manual coordinates, and **no skip
 * control**. App Store guideline 5.1.1(iv) requires a location
 * pre-permission screen to lead to the prompt with no exit or delay
 * affordance; the manual city path is the escape hatch and it is INSIDE
 * the widget, not beside it. A test pins the absence of that control,
 * because a redesign is exactly how it would be lost.
 *
 * ── ONCE IT IS ANSWERED, THE NEXT QUESTION ────────────────────────────
 *
 * The moment a location lands the flow moves straight on to the school.
 * It used to show the city and today's five times for 1.4 seconds first,
 * as proof the app works — and then pull them away before anyone could
 * read them, which looked like a stutter rather than a result. The proof
 * is not lost: the school screen shows the user's own ʿaṣr for the place
 * just set, and the last screen their real Today card.
 *
 * The times are still shown to someone who steps BACK to this screen to
 * check what they entered, with Continue to go on.
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { useClockFormatter } from '../../hooks/useClockFormatter';
import { LocationSetup } from '../../components/LocationSetup';
import { SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import { tabularNumeralStyle } from '../../theme/textScale';
import { previewCoords, previewDay, PREVIEW_ROWS } from '../previewTimes';
import {
  OnboardingFrame,
  OnboardingHeading,
  OnboardingNav,
  PrimaryAction,
  QuietAction,
} from '../OnboardingChrome';
import { IS_WEB_APP } from '../../config/webApp';
import { guessPlaceFromIp, type IpPlace } from '../ipLocation';

export function LocationScreen({
  progress,
  onAdvance,
  change = false,
}: {
  progress: { now: number; total: number } | null;
  onAdvance: () => void;
  /** Come back to because the place that was found is not the right one: open on the search. */
  change?: boolean;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { settings, updateSettings } = usePrayerSettings('locationOnboardingComplete', 'locationMode', 'manualLatitude', 'manualLongitude', 'lastFetchedLatitude', 'lastFetchedLongitude', 'calculationMethod', 'school', 'manualLocationLabel', 'autoLocationLabel');
  const clock = useClockFormatter();
  const done = settings.locationOnboardingComplete;

  /**
   * Mihrab Web opens on a guess — the city the visitor's connection is
   * registered to — put as a question. Yes sets it, the same write a
   * picked search result makes; No, or no guess at all, is this screen as
   * the apps have it. See `../ipLocation`.
   */
  const [guess, setGuess] = useState<IpPlace | null | 'looking'>(
    IS_WEB_APP && !done ? 'looking' : null,
  );
  const [choosing, setChoosing] = useState(false);
  useEffect(() => {
    if (guess !== 'looking') return undefined;
    let live = true;
    void guessPlaceFromIp().then(place => {
      if (live) setGuess(place);
    });
    return () => {
      live = false;
    };
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const offered = !done && !choosing && guess !== null && guess !== 'looking' ? guess : null;
  const acceptGuess = () => {
    if (!offered) return;
    updateSettings({
      locationMode: 'manual',
      manualLatitude: offered.latitude,
      manualLongitude: offered.longitude,
      manualLocationLabel: offered.label,
      locationOnboardingComplete: true,
    });
  };

  const coords = useMemo(() => previewCoords(settings), [settings]);
  const times = useMemo(
    () =>
      coords
        ? previewDay(coords, {
            calculationMethod: settings.calculationMethod,
            school: settings.school,
          })
        : null,
    [coords, settings.calculationMethod, settings.school],
  );

  /**
   * Advance the moment the location lands HERE — never rendering the
   * times in between, not even for a frame.
   *
   * Only when it lands here: hardware back steps within the flow, so
   * somebody can come back to this screen to check what they entered. A
   * location that was already set when the screen mounted shows the times
   * and waits for Continue, rather than bouncing them forward off a screen
   * they came back to look at.
   */
  const [wasDoneOnMount] = useState(done);
  const [another, setAnother] = useState(change);
  const armed = done && wasDoneOnMount && !another;
  // Chosen again: on to the next question, as the first time.
  const where = `${settings.locationMode} ${settings.manualLatitude} ${settings.manualLongitude} ${settings.lastFetchedLatitude} ${settings.lastFetchedLongitude}`;
  const [was] = useState(where);
  const moved = useRef(false);
  const moveOn = useCallback(() => {
    if (moved.current) return;
    moved.current = true;
    onAdvance();
  }, [onAdvance]);
  useEffect(() => {
    if (another && where !== was) moveOn();
  }, [another, where, was, moveOn]);

  // The search is a step within this one: back, on the screen or the phone's
  // own, closes it first.
  const [searching, setSearching] = useState(change);
  const nav = useContext(OnboardingNav);
  const searchNav = useMemo(() => ({ ...nav, back: () => setSearching(false) }), [nav]);
  useEffect(() => {
    if (!searching) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSearching(false);
      return true;
    });
    return () => sub.remove();
  }, [searching]);
  useEffect(() => {
    if (done && !wasDoneOnMount) onAdvance();
  }, [done, onAdvance, wasDoneOnMount]);

  const city =
    settings.manualLocationLabel ?? settings.autoLocationLabel ?? undefined;

  if (!done && !choosing && guess === 'looking') {
    return (
      <OnboardingFrame progress={progress} center>
        <OnboardingHeading
          title={t('onboarding.location.title', 'Where are you?')}
          body={t('onboarding.location.ipLooking', 'Finding your city…')}
        />
        <ActivityIndicator style={styles.looking} color={palette.muted} />
      </OnboardingFrame>
    );
  }

  if (offered) {
    return (
      <OnboardingFrame
        progress={progress}
        center
        footer={
          <>
            <PrimaryAction
              testID="onboarding-location-ip-yes"
              label={t('onboarding.location.ipYes', 'Yes, that’s right')}
              onPress={acceptGuess}
            />
            <QuietAction
              testID="onboarding-location-ip-no"
              label={t('onboarding.location.ipNo', 'No, choose my location')}
              onPress={() => setChoosing(true)}
            />
          </>
        }>
        <OnboardingHeading
          title={t('onboarding.location.ipTitle', {
            city: offered.label,
            defaultValue: 'Are you in {{city}}?',
          })}
          body={t(
            'onboarding.location.ipBody',
            'A guess from your internet connection, so it can be a city or more off. Prayer times depend on where you really are.',
          )}
        />
      </OnboardingFrame>
    );
  }

  const page = (
    <OnboardingFrame
      progress={progress}
      footer={
        // NO skip control on this screen, ever. The only button is the one
        // that moves forward once an answer exists.
        armed ? (
          <>
            <PrimaryAction
              testID="onboarding-location-continue"
              label={t('common.continue', 'Continue')}
              onPress={onAdvance}
            />
            <QuietAction
              testID="onboarding-location-another"
              label={t('onboarding.location.another')}
              onPress={() => {
                setAnother(true);
                setSearching(true);
              }}
            />
          </>
        ) : undefined
      }>
      <OnboardingHeading
        title={t('onboarding.location.title', 'Where are you?')}
        body={
          IS_WEB_APP
            ? t(
                'onboarding.location.bodyWeb',
                'Prayer times depend on where you stand. Your location is kept in this browser, not encrypted, and goes only to a service that needs it to answer — the prayer-time source or the map that names your town — never to us.',
              )
            : t(
                'onboarding.location.body',
                'Prayer times depend on where you stand. Your coordinates are encrypted on this device, and go only to a service that needs them to answer — never to us.',
              )
        }
      />

      {armed && times ? (
        <View style={styles.proof}>
          {city ? (
            <Text
              style={[typeStyle('headline'), styles.city, { color: palette.text }]}>
              {t('onboarding.location.ready', { city, defaultValue: 'Today in {{city}}' })}
            </Text>
          ) : null}
          {PREVIEW_ROWS.map(row => (
            <View key={row} style={styles.row}>
              <Text style={[typeStyle('body'), { color: palette.muted }]}>
                {t(`prayer.${row}`, row)}
              </Text>
              <Text
                style={[
                  typeStyle('body'),
                  tabularNumeralStyle,
                  { color: palette.text },
                ]}>
                {clock(times[row] ?? '')}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.embed}>
          <LocationSetup
            manual={searching}
            onManual={setSearching}
            // The place already set, chosen again: nothing changes to move on by.
            // Asked a moment later, so that a new place has been taken in first:
            // the next question depends on it (London has a school to ask for).
            onSet={another ? () => setTimeout(moveOn, 150) : undefined}
            // This screen asks the question in its own type, in the same
            // voice as the five around it; the widget's own headline and
            // subtitle would ask it a second time, in different words,
            // four lines lower.
            hideIntro
            palette={{
              bg: palette.bg,
              text: palette.text,
              muted: palette.muted,
              border: palette.border,
              accent: palette.accent,
              accentBg: palette.accentBg,
              accentSolid: palette.accentSolid,
              onAccent: palette.onAccent,
              card: palette.card,
              danger: palette.danger,
              flatChrome: palette.flatChrome,
            }}
          />
        </View>
      )}
    </OnboardingFrame>
  );
  return searching && !armed ? <OnboardingNav.Provider value={searchNav}>{page}</OnboardingNav.Provider> : page;
}

const styles = StyleSheet.create({
  embed: { minHeight: 320, marginTop: SPACING.sm },
  looking: { marginTop: SPACING.lg },
  proof: { gap: SPACING.sm, marginTop: SPACING.lg },
  city: { textAlign: 'center', marginBottom: SPACING.sm },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
});

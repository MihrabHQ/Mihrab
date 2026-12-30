/**
 * The first-launch flow: order, transitions, back, and the one write that
 * waits until the end.
 *
 * Each screen owns its question, its controls and its own writes — see
 * `screens/` and docs/design/onboarding-remake.md §3. This file owns only
 * what they share.
 *
 * ── ANSWERS ARE WRITTEN AS THEY ARE MADE ──────────────────────────────
 *
 * Every screen commits on the tap, not at Start. A flow abandoned on the
 * alerts screen keeps the school chosen before it, and someone who
 * force-quits on the shelf keeps everything up to it. `onboardingComplete`
 * is the single exception, because that flag means "this person has been
 * through the flow", which is the one fact that is not true until they
 * have.
 *
 * ── LEAVING IS A DECISION, NOT A GESTURE ──────────────────────────────
 *
 * The route is a modal with no header and no swipe (RootNavigator). The
 * hardware back button steps BACK ONE SCREEN inside the flow rather than
 * dismissing it, and does nothing on the first. That step is worth having
 * precisely because answers are already written: going back to the school
 * screen shows the school the user picked, selected.
 */
import { markWalkthroughFinished } from '../home/HomeFeaturesOffer';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  useLocationSettings,
  usePrayerSettings,
  usePrayerSettingsNow,
} from '../context/PrayerSettingsContext';
import { useBreakpoint } from '../responsive/breakpoints';
import { isReduceMotion } from '../theme/motion';
import type { RootStackParamList } from '../navigation/types';
import { buildOnboardingSteps, onboardingProgress } from './steps';
import { IS_WEB_APP, webApp } from '../config/webApp';
import { SalamScreen } from './screens/SalamScreen';
import { LocationScreen } from './screens/LocationScreen';
import { MadhabScreen } from './screens/MadhabScreen';
import { AlertsScreen } from './screens/AlertsScreen';
import { PersonaliseScreen } from './screens/PersonaliseScreen';
import { ReadyScreen } from './screens/ReadyScreen';
import { useConst } from '../hooks/useConst';
import { providerHidesHanafiAsr } from '../settings/providerUi';
import { effectiveProviderFor } from './sourceDay';
import { OnboardingNav } from './OnboardingChrome';

/** Long enough to read as a change of place, short enough not to wait. */
const TRANSITION_MS = 220;

/**
 * A source that prints one ʿaṣr for everybody (Sweden's, Morocco's…) leaves the
 * school's step nothing to ask: it stood there with five rows of one time
 * under "This sets when Asr begins for you".
 */
function asksNoSchool(settings: Parameters<typeof effectiveProviderFor>[0]): boolean {
  const provider = effectiveProviderFor(settings);
  return provider != null && providerHidesHanafiAsr(provider);
}

export function OnboardingFlow() {
  'use no memo'; // reads the source in force, the reader's own timetable among them (settings/ownTimetable.ts)
  // Subscribe to width changes so the tablet column cap re-evaluates on
  // rotation without a forced remount.
  useBreakpoint();
  const { slice: location, update: updateLocation } = useLocationSettings();
  const { settings, updateSettings } = usePrayerSettings(
    'locationMode', 'manualLatitude', 'manualLongitude', 'lastFetchedLatitude', 'lastFetchedLongitude', 'dataProviderAuto', 'dataProvider', 'calculationMethod', 'school', 'prayerOffsets', 'manualLocationLabel', 'autoLocationLabel',
  );
  const settingsNow = usePrayerSettingsNow();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  // Computed once per mount. Recomputing it as `locationOnboardingComplete`
  // flips mid-flow would drop the step the user is standing on and shift
  // every index under them.
  const [steps] = useState(() =>
    buildOnboardingSteps(location.locationOnboardingComplete, IS_WEB_APP),
  );
  const [index, setIndex] = useState(0);
  /** "Not right?" under the place that was found: the location step opens on its search. */
  const [placeWrong, setPlaceWrong] = useState(false);
  const step = steps[index];

  const fade = useConst(() => new Animated.Value(1));
  const reduceRef = useRef(false);
  useEffect(() => {
    let alive = true;
    void isReduceMotion().then(r => {
      if (alive) reduceRef.current = r;
    });
    return () => {
      alive = false;
    };
  }, []);

  /**
   * Cross-fade on every CHANGE of screen; an instant swap under Reduce
   * Motion. Not on mount: the modal's own presentation already animates
   * the first screen in, and the Reduce Motion read has not resolved yet
   * on the first render — an unconditional fade here would run for
   * exactly the people who asked for none.
   */
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (reduceRef.current) {
      fade.setValue(1);
      return;
    }
    fade.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: TRANSITION_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [index, fade]);

  // Once. A second tap on Start before the modal has gone would pop a
  // second screen — the Settings page the flow was re-run from, say.
  const finished = useRef(false);
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    if (!location.locationOnboardingComplete) {
      // Even when the location step was left unanswered, the flow is over:
      // the Home banners carry that prompt forward with a path back.
      updateLocation({ locationOnboardingComplete: true });
    }
    // The alerts step offered the full-screen alert and the look step
    // showed Sky: the home screen's later offers must not ask again.
    markWalkthroughFinished();
    // Settings and bookmarks live in this browser's storage: ask it to
    // keep them when the disk runs low.
    if (IS_WEB_APP) webApp.keepStorage();
    updateSettings({ onboardingComplete: true });
    navigation.goBack();
  }, [
    location.locationOnboardingComplete,
    navigation,
    updateLocation,
    updateSettings,
  ]);

  const advance = useCallback(() => {
    // Never past the end, and never a dismissal: the last screen does not
    // call this — it calls `finish` through `onFinish` — so nothing but a
    // deliberate Start can end the flow. Mihrab Web has no Start screen:
    // answering its last question is what ends it.
    if (IS_WEB_APP && index >= steps.length - 1) {
      finish();
      return;
    }
    setPlaceWrong(false);
    // Asked of the settings as they are now: the place may have been set a moment ago.
    const skip = asksNoSchool(settingsNow());
    setIndex(i => Math.min(steps[i + 1] === 'madhab' && skip ? i + 2 : i + 1, steps.length - 1));
  }, [finish, index, steps, settingsNow]);

  const back = useCallback(() => {
    const skip = asksNoSchool(settingsNow());
    setIndex(i => (i > 0 ? (steps[i - 1] === 'madhab' && skip ? i - 2 : i - 1) : i));
  }, [steps, settingsNow]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index === 0) return true; // Swallowed: the flow is not dismissible.
      back();
      return true;
    });
    return () => sub.remove();
  }, [back, index]);

  // Without the school's step where it is passed over, so the rule goes on evenly.
  const shown = asksNoSchool(settings) ? steps.filter(id => id !== 'madhab' || id === step) : steps;
  const progress = onboardingProgress(shown, shown.indexOf(step ?? 'salam'));

  const locationAt = steps.indexOf('location');
  const place = settings.locationMode === 'manual' ? settings.manualLocationLabel : settings.autoLocationLabel;
  const nav = useMemo(
    () => ({
      back: index > 0 ? back : null,
      // On the step straight after the place, and there only.
      place: locationAt >= 0 && shown[shown.indexOf('location') + 1] === step ? (place ?? null) : null,
      changePlace: () => {
        setPlaceWrong(true);
        setIndex(locationAt);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, back, locationAt, place, step],
  );

  const body = (() => {
    switch (step) {
      case 'salam':
        return <SalamScreen onAdvance={advance} />;
      case 'location':
        return <LocationScreen progress={progress} onAdvance={advance} change={placeWrong} />;
      case 'madhab':
        return <MadhabScreen progress={progress} onAdvance={advance} />;
      case 'alerts':
        return <AlertsScreen progress={progress} onAdvance={advance} />;
      case 'personalise':
        return <PersonaliseScreen progress={progress} onAdvance={advance} />;
      case 'ready':
        return <ReadyScreen progress={progress} onFinish={finish} />;
      default:
        // Defensive: an empty list would mean every condition was false,
        // which `buildOnboardingSteps` cannot produce.
        return null;
    }
  })();

  return (
    <View style={styles.root}>
      <Animated.View style={[styles.root, { opacity: fade }]}>
        <OnboardingNav.Provider value={nav}>{body}</OnboardingNav.Provider>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});

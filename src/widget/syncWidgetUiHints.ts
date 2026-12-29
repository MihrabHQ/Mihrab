import React, { useEffect, useState } from 'react';
import { noted } from '../utils/quiet';
import { Platform, AppState } from 'react-native';
import { afterFirstPaint } from '../boot/firstPaint';
import { useAllPrayerSettings } from '../context/PrayerSettingsContext';
import type { PrayerAppSettings, WidgetBackgroundMode, WidgetHighlightId } from '../settings/types';
import { WIDGET_BACKGROUND_MODES, WIDGET_SINCE_ADHAN_CHOICES } from '../settings/types';
import { getPrayerWidgetModule } from '../native/PrayerWidget';
import { appAccentHexForWidget, widgetPatchForAccent } from '../settings/widgetAccent';
import { coerceWidgetTimeScale } from '../settings/storage';
import { getSkyThemeDay, useSkyTheme } from '../theme/skyTheme';
import { PALETTE_STEPS, skyMoodFor, widgetSkyColors } from '../theme/skyMoods';
import { widgetSkySchedule } from './widgetSkySchedule';

// 'dynamic' is gone (2026-08-27), so a native side still reporting it is
// not adopted back into settings.
const VALID_WIDGET_HIGHLIGHT_IDS = new Set<string>([
  'green', 'teal', 'blue', 'amber', 'custom',
]);

/**
 * #127: When the user has the unified dynamic-colors toggle on (iOS
 * dynamic), the widget follows the OS palette. When off, the
 * `widgetHighlightId` is kept in sync with the app accent picker, so the
 * widget gets the same color the user picked for the app.
 */
function useDynamicHighlightForWidget(settings: PrayerAppSettings): boolean {
  // ANDROID WIDGETS NEVER FOLLOW MATERIAL YOU (2026-08-27, by request).
  //
  // The app may still; the widget may not. A wallpaper-derived accent gave
  // the card a hue with no relationship to the one the user picked, and on
  // some wallpapers barely any contrast against the card itself. The
  // highlight is now whatever the widget settings say, or green.
  //
  // The native side ignores the stored flag too, so a widget drawn before
  // JS has run this time — after a boot or a restore — is already right.
  // This half stops the app asking for something that will not happen.
  if (Platform.OS === 'android') return false;
  return settings.useSystemDynamicTheme;
}

function syncNativeWidgetAppearance(
  settings: PrayerAppSettings,
  dynamicHl: boolean,
): void {
  const mod = getPrayerWidgetModule();
  const hex =
    settings.widgetHighlightId === 'custom'
      ? settings.widgetHighlightCustomHex
      : null;

  if (Platform.OS === 'android' && mod?.setAndroidWidgetAppearance) {
    // No 'dynamic' to translate any more: `coerceWidgetHighlightId` turns
    // an older build's stored value into the default on load, so what
    // arrives here is always an id the drawing code knows.
    void mod.setAndroidWidgetAppearance(
      settings.androidWidgetBackgroundOpacity,
      settings.widgetHighlightId,
      hex,
      dynamicHl,
      settings.tintedSurfaces,
    );
    void mod.setAndroidWidgetBackground?.(
      settings.androidWidgetBackgroundMode,
      settings.androidWidgetBackgroundMode === 'custom' ? settings.androidWidgetBackgroundCustomHex : null,
    );
    // The app's own look, for a card that follows it and for the "App
    // accent" choices on any card. Under Material You the app has no accent
    // of its own to give: the widgets keep their stored highlight.
    void mod.setAndroidWidgetAppLook?.(
      settings.appearance,
      settings.useSystemDynamicTheme ? null : appAccentHexForWidget(settings.appAccentId, settings.appAccentCustomHex),
      settings.androidWidgetHighlightOwn,
      settings.androidWidgetTextAccent,
    );
    void mod.setAndroidPrayerWidgetDisplay?.(
      settings.androidWidgetTextColor,
      settings.androidWidgetShowLocation,
      settings.androidWidgetShowCountdown,
      settings.androidWidgetShowTable,
      settings.androidWidgetTimeScale,
      settings.widgetSinceAdhanMinutes,
    );
    return;
  }

  if (Platform.OS === 'ios' && mod?.setIosWidgetHighlightAppearance) {
    void mod.setIosWidgetHighlightAppearance(
      settings.widgetHighlightId,
      hex,
      dynamicHl,
      settings.tintedSurfaces,
    );
  } else if (Platform.OS === 'ios' && mod?.setWidgetHighlightDynamic) {
    void mod.setWidgetHighlightDynamic(dynamicHl);
  }

  if (Platform.OS === 'ios' && mod?.setUiHints) {
    void mod.setUiHints('fixed', false);
  }
}

/**
 * What the app should adopt from the prayer-times widget's stored options
 * (set from the widget's own settings screen). Only real changes, and only
 * well-formed values.
 */
export function prayerWidgetDisplayUpdates(
  display: {
    textHex: string;
    showLocation: boolean;
    showCountdown: boolean;
    showTable: boolean;
    timeScale: number;
    sinceAdhan?: number;
  },
  current: PrayerAppSettings,
): Partial<PrayerAppSettings> {
  const updates: Partial<PrayerAppSettings> = {};
  const hex = typeof display.textHex === 'string' ? display.textHex.trim().toUpperCase() : '';
  if (/^#[0-9A-F]{6}$/.test(hex) && hex !== current.androidWidgetTextColor.toUpperCase()) {
    updates.androidWidgetTextColor = hex;
  }
  if (typeof display.showLocation === 'boolean' && display.showLocation !== current.androidWidgetShowLocation) {
    updates.androidWidgetShowLocation = display.showLocation;
  }
  if (typeof display.showCountdown === 'boolean' && display.showCountdown !== current.androidWidgetShowCountdown) {
    updates.androidWidgetShowCountdown = display.showCountdown;
  }
  if (typeof display.showTable === 'boolean' && display.showTable !== current.androidWidgetShowTable) {
    updates.androidWidgetShowTable = display.showTable;
  }
  const scale = coerceWidgetTimeScale(display.timeScale);
  if (scale !== current.androidWidgetTimeScale) updates.androidWidgetTimeScale = scale;
  // Time since the adhan (#111): the widget's own screen can set it too.
  // Only one of the offered choices, and never the "nothing stored" -1.
  const since = display.sinceAdhan;
  if (
    typeof since === 'number' &&
    (WIDGET_SINCE_ADHAN_CHOICES as readonly number[]).includes(since) &&
    since !== current.widgetSinceAdhanMinutes
  ) {
    updates.widgetSinceAdhanMinutes = since;
  }
  return updates;
}

/**
 * What the app should adopt of the widgets' background, which the widget's
 * own settings screen can change while the app is closed. Only a mode the
 * app knows, and a custom colour only where it is one.
 */
export function widgetBackgroundUpdates(
  native: { bgMode?: string; bgHex?: string; highlightOwn?: boolean; textAccent?: boolean },
  current: PrayerAppSettings,
): Partial<PrayerAppSettings> {
  const updates: Partial<PrayerAppSettings> = {};
  const mode = typeof native.bgMode === 'string' ? native.bgMode.trim().toLowerCase() : '';
  if ((WIDGET_BACKGROUND_MODES as readonly string[]).includes(mode) && mode !== current.androidWidgetBackgroundMode) {
    updates.androidWidgetBackgroundMode = mode as WidgetBackgroundMode;
  }
  const hex = typeof native.bgHex === 'string' ? native.bgHex.trim().toUpperCase() : '';
  if (/^#[0-9A-F]{6}$/.test(hex) && hex !== current.androidWidgetBackgroundCustomHex.toUpperCase()) {
    updates.androidWidgetBackgroundCustomHex = hex;
  }
  // Whose the highlight is, and the text in the accent: both can be set on
  // the widget's own screen.
  if (typeof native.highlightOwn === 'boolean' && native.highlightOwn !== current.androidWidgetHighlightOwn) {
    updates.androidWidgetHighlightOwn = native.highlightOwn;
  }
  if (typeof native.textAccent === 'boolean' && native.textAccent !== current.androidWidgetTextAccent) {
    updates.androidWidgetTextAccent = native.textAccent;
  }
  return updates;
}

/**
 * Android's widgets take the app's own Sky colours — its page and accent,
 * light by day — because their text follows the card. iOS's draw light
 * text only and keep the dark card in the hour's hue (`widgetSkyColors`).
 */
const WIDGET_TAKES_APPS_OWN_SKY = Platform.OS === 'android';

/** Syncs widget highlight / Android opacity with app settings (and Theme → System colors for dynamic accent). */
export function useSyncWidgetUiHints(): void {
  const { hydrated, settings, updateSettings } = useAllPrayerSettings();
  const dynamicHl = useDynamicHighlightForWidget(settings);
  const [nativeSynced, setNativeSynced] = useState(Platform.OS !== 'android');

  // Keep a ref to the latest settings so AppState listener uses fresh values
  const settingsRef = React.useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    if (!hydrated || Platform.OS !== 'android') return;

    const syncFromNative = () => {
      const mod = getPrayerWidgetModule();
      if (mod?.getAndroidWidgetAppearance) {
        mod.getAndroidWidgetAppearance().then(nativeSettings => {
          if (nativeSettings) {
            const currentSettings = settingsRef.current;
            const updates: Partial<PrayerAppSettings> = {};
            if (nativeSettings.opacity !== currentSettings.androidWidgetBackgroundOpacity) {
              updates.androidWidgetBackgroundOpacity = nativeSettings.opacity;
            }
            // The dynamic flag is NOT adopted back any more. This effect is
            // Android-only, Android widgets no longer have a dynamic mode,
            // and reading an older build's stored flag into settings would
            // put 'dynamic' back into the app's own accent state for a
            // widget that is not going to honour it.
            const hlId = nativeSettings.highlightId;
            if (hlId !== currentSettings.widgetHighlightId && VALID_WIDGET_HIGHLIGHT_IDS.has(hlId)) {
              updates.widgetHighlightId = hlId as WidgetHighlightId;
            }
            if (nativeSettings.highlightHex && nativeSettings.highlightHex !== currentSettings.widgetHighlightCustomHex) {
              updates.widgetHighlightCustomHex = nativeSettings.highlightHex;
            }
            const background = widgetBackgroundUpdates(nativeSettings, currentSettings);
            Object.assign(updates, background);
            // Back to "App" from the widget's own screen: the app's accent
            // is the widgets' highlight again (WidgetBackground does the
            // same when it is chosen in the app).
            if (background.androidWidgetBackgroundMode === 'app' && !currentSettings.useSystemDynamicTheme) {
              Object.assign(updates, widgetPatchForAccent(currentSettings.appAccentId, currentSettings.appAccentCustomHex));
            }
            if (Object.keys(updates).length > 0) {
              updateSettings(updates);
            }
          }
        }).catch(e => console.error('Failed to get widget appearance', e))
        .then(() => mod.getAndroidPrayerWidgetDisplay?.())
        .then(display => {
          // The prayer-times widget's own options, which its settings screen
          // (long-press → settings) can change while the app is closed.
          if (!display) return;
          const current = settingsRef.current;
          const updates = prayerWidgetDisplayUpdates(display, current);
          if (Object.keys(updates).length > 0) updateSettings(updates);
        }).catch(e => console.error('Failed to get prayer widget display', e))
        .finally(() => setNativeSynced(true));
      } else {
        setNativeSynced(true);
      }
    };

    syncFromNative();

    const subscription = AppState.addEventListener('change', nextAppState => {
      if (nextAppState === 'active') {
        syncFromNative();
      }
    });

    return () => {
      subscription.remove();
    };
    // `updateSettings` is a `useCallback` with no dependencies of its own
    // (PrayerSettingsContext), so it is the same function for the life of
    // the provider and listing it cannot re-subscribe this listener.
  }, [hydrated, updateSettings]);

  useEffect(() => {
    if (!hydrated || !nativeSynced) {
      return;
    }
    syncNativeWidgetAppearance(settings, dynamicHl);
  }, [
    hydrated,
    nativeSynced,
    dynamicHl,
    settings,
  ]);

  // The Sky theme on the widgets (theme/skyMoods.ts, `widgetSkyColors`):
  // the hour's colours whenever they change, and nothing — the widget's
  // own settings again — when the theme is off.
  const skyOn = settings.appearance === 'sky';
  const sky = useSkyTheme(skyOn);
  const skyColors = skyOn ? widgetSkyColors(skyMoodFor(sky.passage, sky.t, PALETTE_STEPS, undefined, sky.light), WIDGET_TAKES_APPS_OWN_SKY) : null;
  const skyBg = skyColors?.bg ?? null;
  const skyAccent = skyColors?.accent ?? null;
  useEffect(() => {
    if (!hydrated || !nativeSynced || Platform.OS !== 'android') return;
    const mod = getPrayerWidgetModule();
    void mod?.setAndroidWidgetSky?.(skyBg, skyAccent)?.catch(noted('widget/syncWidgetUiHints'));
  }, [hydrated, nativeSynced, skyBg, skyAccent]);

  // And the whole day ahead (widget/widgetSkySchedule.ts), so a widget
  // drawn at Isha or at an unlock in the small hours wears that hour's
  // sky, not the one the app was last open in. Written once per day, per
  // place and per variant — the sky store's day changes at midnight and
  // when the reader moves — and cleared when the theme is turned off.
  const day = skyOn ? getSkyThemeDay() : null;
  const dayKey = day
    ? `${day.day}|${JSON.stringify(day.times)}|${day.tomorrowFajr ?? ''}|${day.where?.latitude ?? ''},${day.where?.longitude ?? ''}|${settings.skyVariant}`
    : null;
  useEffect(() => {
    if (!hydrated || !nativeSynced) return;
    const mod = getPrayerWidgetModule();
    if (!mod?.setWidgetSkySchedule) return;
    if (!day || !dayKey) {
      void mod.setWidgetSkySchedule(null).catch(noted('widget/syncWidgetUiHints'));
      return;
    }
    // Three hundred samples of the sky, each a sun, a moon and a mood: a
    // hundred milliseconds of the JS thread, which is the launch run's
    // (boot/firstPaint.ts) — so after the first paint and the run, with
    // the rest of the launch's side work, not under its frames.
    let cancelled = false;
    void afterFirstPaint().then(() => {
      if (cancelled) return;
      const schedule = widgetSkySchedule(day, settings.skyVariant, WIDGET_TAKES_APPS_OWN_SKY);
      void mod.setWidgetSkySchedule?.(schedule.length ? JSON.stringify(schedule) : null).catch(noted('widget/syncWidgetUiHints'));
    });
    return () => {
      cancelled = true;
    };
    // `day` is read through `dayKey`: the store hands out the same object
    // until the day, the place or the times change, and the key says so.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, nativeSynced, dayKey]);
}

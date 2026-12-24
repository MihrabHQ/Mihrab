/**
 * Canonical typed interface for the PrayerWidget native module (Android + iOS).
 *
 * Use `getPrayerWidgetModule()` rather than accessing NativeModules directly
 * so the TurboModule / legacy bridge fallback is handled in one place.
 */
import { TurboModuleRegistry } from 'react-native';
import NativePrayerWidget from './specs/NativePrayerWidget';
import { nativeModule } from './nativeModule';

/** One widget's sample, as `renderPreviews` hands it over. */
export type WidgetPicture = { uri: string; width: number; height: number; kind: string };

export interface PrayerWidgetInterface {
  /** Push a JSON-serialised WidgetPrayerPayload to the home-screen widget. */
  setData(json: string): Promise<void>;

  /**
   * Push v1 and the widget contract's v2 (docs/rewrite-plan.md, step 1.4)
   * in one write, so the two can never describe different moments: a v2
   * left behind by an older write would be read in preference to a newer v1.
   * `setData` alone clears any v2 for the same reason. Since step 1.7 the
   * app passes `''` for v1: v2 is written alone and the stored v1 removed.
   * Absent on a binary older than the one that added it.
   */
  setDataV2?(json: string, v2: string): Promise<void>;

  // ── Android appearance ────────────────────────────────────────────────────
  setAndroidWidgetAppearance?(
    opacity: number,
    highlightId: string,
    highlightHex: string | null,
    highlightDynamic: boolean,
    /** "Tinted surfaces": wash the widget card toward the accent. */
    tinted: boolean,
  ): Promise<void>;
  /**
   * The Sky theme on the widgets: a dark card and an accent in the hour's
   * colours, or both null to hand the widget back to its own settings.
   */
  setAndroidWidgetSky?(bgHex: string | null, accentHex: string | null): Promise<void>;
  /** Whose colour the widgets' card is: 'app', or 'dark' | 'light' | 'custom' (+ #RRGGBB). */
  setAndroidWidgetBackground?(mode: string, hex: string | null): Promise<void>;
  /**
   * What the widgets take from the app's own look: its theme, its accent as
   * a colour (null: none to give), whether the widgets' highlight is their
   * own, and whether their text is drawn in the accent.
   */
  setAndroidWidgetAppLook?(theme: string, accentHex: string | null, highlightOwn: boolean, textAccent: boolean): Promise<void>;
  /**
   * The Sky theme's whole day on the widgets, Android and iOS: the JSON
   * of `widgetSkySchedule` (widget/widgetSkySchedule.ts) — from which
   * minute of the local day the card and the accent are which colour —
   * read natively each time a widget is drawn, or null when the theme is
   * off. Absent on a binary older than the one that added it.
   */
  setWidgetSkySchedule?(json: string | null): Promise<void>;
  /**
   * The prayer-times widget's own display options: text colour, which parts
   * are shown, and the size of the times in percent. Absent on a binary
   * older than the one that added it.
   */
  setAndroidPrayerWidgetDisplay?(
    textHex: string,
    showLocation: boolean,
    showCountdown: boolean,
    showTable: boolean,
    timeScalePercent: number,
    /** Time since the adhan (#111), minutes; 0 is off. */
    sinceAdhanMinutes: number,
  ): Promise<void>;
  /**
   * The Tilawah widget's card (Android): the JSON of `TilawahWidgetState`
   * (widget/tilawahWidget.ts) — the listen's place, whether it plays, and
   * the words the card is drawn with — or null for none yet. Absent on a
   * binary older than the one that added it.
   */
  setAndroidTilawahWidget?(json: string | null): Promise<void>;
  /**
   * What Android Auto lists under Mihrab: the JSON of `CarCatalogue`
   * (car/carCatalogue.ts). Absent on a binary older than the one that added it.
   */
  setAndroidCarCatalogue?(json: string | null): Promise<void>;
  /** What the car shows when a listen could not start; null to clear it. */
  setAndroidCarError?(message: string | null): Promise<void>;
  getAndroidPrayerWidgetDisplay?(): Promise<{
    textHex: string;
    showLocation: boolean;
    showCountdown: boolean;
    showTable: boolean;
    timeScale: number;
    /** -1 when the native side has never stored one. */
    sinceAdhan?: number;
  } | null>;
  getAndroidWidgetAppearance?(): Promise<{
    opacity: number;
    highlightId: string;
    highlightHex: string;
    highlightDynamic: boolean;
    tinted?: boolean;
    bgMode?: string;
    bgHex?: string;
    highlightOwn?: boolean;
    textAccent?: boolean;
  } | null>;

  /** The same card, for the iPhone's and iPad's Tilawah widget. Absent on a binary older than the one that added it. */
  setIosTilawahWidget?(json: string | null): Promise<void>;

  // ── iOS appearance ────────────────────────────────────────────────────────
  setIosWidgetHighlightAppearance?(
    highlightId: string,
    highlightHex: string | null,
    highlightDynamic: boolean,
    /** "Tinted surfaces": wash the widget card toward the accent. */
    tinted: boolean,
  ): Promise<void>;
  /** Legacy iOS API — prefer setIosWidgetHighlightAppearance when available. */
  setWidgetHighlightDynamic?(enabled: boolean): Promise<void>;
  /** Legacy iOS API. */
  setUiHints?(style: string, oledBackground: boolean): Promise<void>;

  // ── The Log Today widget's tap queue ──────────────────────────────────────
  /**
   * Hand over every tap queued by the Log Today widget and clear it.
   *
   * A JSON string, not a bridge array, so the JS side runs it through
   * `coerceLogQueue` like anything else that crosses a process boundary —
   * these end up in the journal. Both platforms — Android's widget posts a
   * PendingIntent to a receiver and iOS 17's runs an AppIntent, and neither
   * of those processes can write an encrypted blob whose key lives here.
   * Absent on any build older than the one that added it, which is the
   * normal state during a staged rollout rather than an error.
   */
  takeLogQueue?(): Promise<string>;

  /**
   * The same hand-over for the Tasbih widget's queue.
   *
   * A separate call rather than one queue with a `kind` field: the two have
   * different rules — a log tap is a set member and a dhikr tap is a
   * sequence — and one string that two sets of rules both parse is a string
   * that will eventually be parsed by the wrong one.
   */
  takeTasbihQueue?(): Promise<string>;

  /**
   * Android: the widgets on the home screen as they are drawn now — one of
   * each kind placed, the prayer times first; with none placed, the two
   * prayer-times cards — each a PNG data URI `widthDp` wide with its size in
   * dp (WidgetLivePreview.kt). Absent on other platforms and older builds.
   */
  renderPreviews?(widthDp: number): Promise<WidgetPicture[]>;
}

/**
 * Returns the PrayerWidget native module, trying the legacy NativeModules
 * bridge first (works in both Turbo and non-Turbo builds), then falling back
 * to TurboModuleRegistry.  Returns null when the module is unavailable
 * (e.g. JS-only test environments).
 */
export function getPrayerWidgetModule(): PrayerWidgetInterface | null {
  const legacy = nativeModule(NativePrayerWidget, 'PrayerWidget') as
    | PrayerWidgetInterface
    | undefined;
  if (legacy?.setData) {
    return legacy;
  }
  try {
    // TurboModuleRegistry.get requires T to extend TurboModule; cast via unknown
    // since PrayerWidget is a legacy NativeModule, not a TurboModule spec.
    const turbo = TurboModuleRegistry.get(
      'PrayerWidget',
    ) as PrayerWidgetInterface | null;
    if (turbo) return turbo;
  } catch {
    // TurboModuleRegistry.get can throw when the module is not registered.
  }
  return null;
}

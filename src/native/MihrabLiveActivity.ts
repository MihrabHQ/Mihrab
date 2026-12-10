/**
 * Typed wrapper for the MihrabLiveActivity native module (Android).
 *
 * The Android Live Activity is rendered via a custom RemoteViews layout
 * declared in:
 *   • android/app/src/main/res/layout/live_activity_collapsed.xml
 *   • android/app/src/main/res/layout/live_activity_expanded.xml
 * Both layouts include a `Chronometer` view configured for count-down,
 * a `ProgressBar` showing fraction of time elapsed between the previous
 * and next prayer, and (in the expanded view) six row slots populated
 * from the payload.
 *
 * On Android 16+ the notification carries `android.shortCriticalText`
 * in its extras so the system shade can promote it to the status-bar
 * "Live Update" chip — Android's closest analogue to iOS's Dynamic
 * Island.
 *
 * `getMihrabLiveActivityModule()` returns null on platforms where the
 * module isn't linked (iOS, JS-only tests). Callers should fall through
 * to the notifee path when it returns null.
 */
import { Platform } from 'react-native';
import NativeMihrabLiveActivity from './specs/NativeMihrabLiveActivity';
import { nativeModule } from './nativeModule';

/**
 * One event on the card.
 *
 * `mode` is how this event announces itself — the same three the home
 * rows cycle through (`settings/alertModes.ts`), already resolved
 * against the master notifications switch and the chosen sound. It
 * rides on every row of every day rather than on the payload's head
 * because the card advances to the next event BY ITSELF, natively, when
 * a time passes: a single "the next one is set to X" field would be
 * describing the previous prayer within minutes, which is how the
 * button it replaced ended up offering to unmute Sunrise.
 */
export type LiveActivityRow = {
  key: string;
  name: string;
  time: string;
  display?: string;
  mode?: 'adhan' | 'notification' | 'silent';
};

export type MihrabLiveActivityPayload = {
  /** Localised prayer name for the upcoming prayer. */
  nextLabel: string;
  /**
   * CANONICAL 24-hour `HH:mm` for the upcoming prayer.
   *
   * Parsed natively: `MihrabLiveActivityModule` turns it into a
   * `LocalTime` for the Android 17 "At <time>" metric, which the SYSTEM
   * then formats to the device's own clock. Draw `nextTimeDisplay`.
   */
  nextTime: string;
  /**
   * The same time, written the way the user reads a clock (issue #18).
   * Equal to `nextTime` on a 24-hour clock — this one is small enough
   * that a copy costs nothing, unlike the per-row field.
   */
  nextTimeDisplay: string;
  /** Stable row key for the upcoming prayer (e.g. 'Fajr'). */
  nextKey: string;
  /** ms-since-epoch of the upcoming prayer — drives the Chronometer
   *  countdown and the progress-bar fraction calculation. */
  nextEpochMs: number;
  /** ms-since-epoch of the PREVIOUS prayer. The native foreground
   *  service uses (now - prev) / (next - prev) to recompute the
   *  progress bar on every minute-tick so the bar advances even when
   *  the app isn't open. */
  prevEpochMs: number;
  /** Already-localised title rendered in `setContentTitle`; mostly
   *  shown by Wear OS / connected devices that ignore RemoteViews. */
  title: string;
  /** Already-localised body for the same fallback path. */
  body: string;
  /** 0..1 — fraction of elapsed time between previous prayer and next.
   *  Computed JS-side; the native module just renders. */
  progressFraction: number;
  /** Chronological prayer list. Each row carries the stable `key`, the
   *  localised long `name`, and the HH:MM `time`. */
  rows: LiveActivityRow[];
  /** Sunrise row sent separately so the native module can splice it
   *  into slot 1 only when the user has the toggle on. */
  sunriseRow?: LiveActivityRow;
  /** Enabled pre-dawn night rows (Islamic Midnight / Last Third) for the
   *  currently-shown day. Added as timeline markers + countdown candidates. */
  extraRows?: LiveActivityRow[];
  /** Multi-day schedule (index 0 = today). The foreground-service ticker
   *  uses this to recompute the next/previous prayer against the absolute
   *  dated schedule, so the countdown rolls onto the correct day's times
   *  without the app being reopened. Each day carries the localised long
   *  prayer names. Optional — when absent the service falls back to the
   *  single-day `rows` + HH:MM advance logic. */
  days?: {
    dateKey: string;
    /** Hijri label for this day; the native ticker promotes it to the
     *  top-level hijriLabel as the day rolls over. */
    hijriLabel?: string;
    rows: LiveActivityRow[];
    sunriseRow?: LiveActivityRow;
    extraRows?: LiveActivityRow[];
  }[];
  /** Hijri caption, empty string → omit. */
  hijriLabel: string;
  /** Location caption — already shortened to the first comma-separated
   *  component by the JS side. */
  locationLabel: string;
  /** App accent hex (#RRGGBB) — drives the dot, chronometer text,
   *  progress-bar tint. */
  accentHex: string;
  /** When true, the native module re-resolves the live Material You system
   *  accent on each repost instead of using `accentHex` (Android system
   *  colours on), so the tint matches the app and auto-updates on wallpaper
   *  colour changes without reopening. */
  systemAccent?: boolean;
  /** "Tinted surfaces" — when on, the notification is colourised so the whole
   *  card takes the accent as its background, matching the app's tinted
   *  chrome. Off keeps the neutral system notification with only the accent
   *  as the small-icon / progress tint. */
  tinted?: boolean;
  /** Android Live Activity visual style (both keep the chip + AOD):
   *   'timeline'  — full prayer-day ProgressStyle timeline + inline countdown.
   *   'countdown' — countdown-focused: big countdown title + prayer name/time. */
  design?: 'timeline' | 'countdown' | 'markers';
  /** Display knobs. */
  compactMode: boolean;
  showSunrise: boolean;
  showHijri: boolean;
  showLocation: boolean;
  /** Localised "Prayer countdown active" text for the silent FGS
   *  placeholder notification — respects the app's selected language
   *  rather than the device OS locale. */
  fgsText?: string;
  // ── Android 17 enhancements ──────────────────────────────────────
  /** Optional second metric on the countdown (MetricStyle) design.
   *  'time' = prayer clock time, 'elapsed' = since previous prayer. */
  /**
   * Always 'time' now — the next prayer's clock time beside the countdown.
   * It was a setting with an 'off' choice; see settings/types.ts for why a
   * picker with one sensible answer stopped being a picker.
   */
  secondMetric?: 'time';
  /** When true, show the alert-mode action — one tap cycles the upcoming
   *  event through the modes its row allows, for that occurrence only.
   *  False when notifications are off altogether, where a cycle would be
   *  offering to change something the master switch has already decided. */
  alertActionEnabled?: boolean;
  /** The three state words, already localised — the same ones the home
   *  rows print under their glyph, so the card and the row never call the
   *  same mode two different things. */
  alertLabelAdhan?: string;
  alertLabelNotification?: string;
  alertLabelSilent?: string;
  /** Appended to the state word while an override is live ("Alert · once"),
   *  and only then: with no override the button is showing the standing
   *  setting, and marking that as temporary would be a lie. */
  alertOnceWord?: string;
  /** When true, show the second "hide/show on lock screen" toggle action that
   *  controls whether the ongoing Live Activity appears on the lock screen /
   *  always-on display (independent of the master on/off setting). */
  aodActionEnabled?: boolean;
  /** Localised labels for the lock-screen visibility toggle. `aodHideLabel`
   *  shows while the card is visible on the lock screen (press → hide);
   *  `aodShowLabel` shows while it is hidden (press → show). */
  aodHideLabel?: string;
  aodShowLabel?: string;
  /** Localised "now" word for the brief "it's <prayer>" arrival state. */
  nowWord?: string;
  /** Localised metric labels for the countdown design: "In" (countdown),
   *  "At" (prayer time), "Since" (elapsed). */
  inWord?: string;
  atWord?: string;
  sinceWord?: string;
  /** Data the native alert-mode action forwards to the HeadlessJS task so
   *  it can re-create the upcoming event's trigger on the channel its new
   *  mode asks for — or cancel it, for silent. */
  atPrayerBody?: string;
  adhanChannelId?: string;
  adhanSoundId?: string;
  defaultChannelId?: string;
};

export interface MihrabLiveActivityInterface {
  display(payloadJson: string): Promise<void>;
  /**
   * The shared Live Activity payload (the contract's `LiveActivity`,
   * step 1.5), adapted natively to the minute it draws at and kept for the
   * roll-forward. Optional: a JS bundle can outlive the native module.
   */
  displayV2?(liveActivityJson: string): Promise<void>;
  cancel(): Promise<void>;
  /** Forget the one-occurrence override and repaint the card without it.
   *  Optional: a JS bundle can outlive the native module that has it. */
  clearAlertOverride?(): Promise<void>;
  /** Set it, for one occurrence, from outside the card (issue #152). Optional, as above. */
  setAlertOverride?(epochMs: number, key: string, mode: string): Promise<void>;
  /** Whether Android will show the card as a Live Update. Optional, as above. */
  promotionStatus?(): Promise<LiveUpdatePromotion>;
  /** The system's Live Updates switch for this app. Optional, as above. */
  openPromotionSettings?(): Promise<void>;
}

/**
 * What the system says about the card being a Live Update — the
 * status-bar chip and the always-on display (Android 16 and later).
 */
export type LiveUpdatePromotion = {
  /** False below Android 16: there is no chip to be allowed or not. */
  supported: boolean;
  /** The app may post notifications at all. */
  notifications: boolean;
  /** "Live Updates" is on for this app in the system's settings. */
  promoted: boolean;
};

export function getMihrabLiveActivityModule(): MihrabLiveActivityInterface | null {
  const mod = nativeModule(NativeMihrabLiveActivity, 'MihrabLiveActivity') as
    | MihrabLiveActivityInterface
    | undefined;
  if (mod?.display) return mod;
  return null;
}

/**
 * Clear the native half of the one-occurrence override.
 *
 * The JS half lives in AsyncStorage and the native half in the Live
 * Activity's own preferences, because the card's button has to be able to
 * label itself with no JS runtime alive. A reset has to reach both, and
 * this is the second one.
 *
 * Never throws: the row's reset has already done the part that decides
 * what the prayer sounds like, and a card whose button keeps a stale
 * marker until its next repost is a smaller wrong than a reset that
 * appears to fail.
 */
export async function clearNativeAlertOverride(): Promise<void> {
  try {
    await getMihrabLiveActivityModule()?.clearAlertOverride?.();
  } catch (e) {
    console.warn('[liveActivity] clearAlertOverride failed', e);
  }
}

/**
 * Set the native half of the one-occurrence override — what the card's
 * button reads — to match the JS half just written. Never throws, as above.
 */
export async function setNativeAlertOverride(
  epochMs: number,
  key: string,
  mode: string,
): Promise<void> {
  try {
    await getMihrabLiveActivityModule()?.setAlertOverride?.(epochMs, key, mode);
  } catch (e) {
    console.warn('[liveActivity] setAlertOverride failed', e);
  }
}

/**
 * Why Android is not showing the card as the app means it, if it is not:
 *  - 'notifications': Mihrab may not post notifications at all, so there
 *    is no card anywhere — only a foreground service nobody can see;
 *  - 'promotion': "Live Updates" is off for Mihrab in the system's
 *    settings, so the card is an ordinary notification — no chip in the
 *    status bar, nothing on the always-on display.
 * Null when neither, and wherever it cannot be known. Nothing in the app
 * said either of these before; the feature just looked broken.
 */
export type LiveUpdateBlock = 'notifications' | 'promotion' | null;

export async function liveUpdateBlock(): Promise<LiveUpdateBlock> {
  if (Platform.OS !== 'android') return null;
  try {
    const status = await getMihrabLiveActivityModule()?.promotionStatus?.();
    if (!status) return null;
    if (!status.notifications) return 'notifications';
    return status.supported && !status.promoted ? 'promotion' : null;
  } catch {
    return null;
  }
}

/** Opens the system page with the Live Updates switch. Never throws. */
export async function openLiveUpdateSettings(): Promise<void> {
  try {
    await getMihrabLiveActivityModule()?.openPromotionSettings?.();
  } catch (e) {
    console.warn('[liveActivity] openPromotionSettings failed', e);
  }
}

/**
 * The window's insets, for the first render (Android).
 *
 * `SafeAreaProvider` draws nothing until it knows them, and it asked the window
 * by mounting an empty view and waiting to be told: some forty milliseconds of
 * every launch with the JavaScript standing still. Android has them once the
 * window is first laid out, which is usually before the root renders, and the
 * library reads them then (`initialWindowMetrics`); where the JavaScript is the
 * quicker, the last launch's stand in, if the screen is the size it was. Either
 * way the provider is still told what they are, and corrects them.
 */
import { useEffect } from 'react';
import { Dimensions, Platform } from 'react-native';
import { initialWindowMetrics, useSafeAreaFrame, useSafeAreaInsets, type Metrics } from 'react-native-safe-area-context';
import { LAUNCH_KEYS, launchKeep, launchReadNow } from './launchReads';

let asked = false;

const size = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
// The screen's, not the window's: this early Android has not said yet how far the window runs under the bars.
const screenNow = (): string => {
  const { width, height, scale } = Dimensions.get('screen');
  return `${Math.round(width)}x${Math.round(height)}@${scale}`;
};

function kept(): Metrics | null {
  const raw = launchReadNow(LAUNCH_KEYS.insets);
  if (!raw) return null;
  try {
    const { screen, insets, frame } = JSON.parse(raw) as Partial<Metrics> & { screen?: string };
    if (screen !== screenNow() || !insets || !frame) return null;
    const all = [insets.top, insets.right, insets.bottom, insets.left, frame.x, frame.y, frame.width, frame.height]; // rtl-safe: the window's physical edges
    return all.every(size) && frame.width > 0 && frame.height > 0 ? { insets, frame } : null;
  } catch {
    return null;
  }
}

/** For `SafeAreaProvider`: once per window of the app. Null: it waits to be told, as it always did. */
export function launchMetrics(): Metrics | null {
  if (Platform.OS !== 'android') return null;
  // The library reads the window once per process: a later window goes by what was last seen.
  const first = !asked;
  asked = true;
  return (first ? initialWindowMetrics : null) ?? kept();
}

/** Keeps the insets for the next launch. Draws nothing. */
export function KeepInsets(): null {
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const next = JSON.stringify({ screen: screenNow(), insets, frame });
    if (next !== launchReadNow(LAUNCH_KEYS.insets)) launchKeep(LAUNCH_KEYS.insets, next);
  }, [insets, frame]);
  return null;
}

/** Tests. */
export function _resetLaunchInsetsForTests(): void {
  asked = false;
}

/**
 * Whether this device can show the Live Activity at all: every phone and
 * tablet, and a Mac from macOS 27.3, where a Mac app may start one of its own
 * (in the menu bar). Not Windows, Linux or a browser.
 *
 * `Platform.Version` on the Mac is macOS's number or the iOS one it goes with;
 * from 26 on they are the same, and before that both are lower.
 */
import { Platform } from 'react-native';
import { isDesktop, isMacCatalyst } from '../responsive/breakpoints';

export function macShowsLiveActivities(version: string | number): boolean {
  const [major = 0, minor = 0] = String(version).split('.').map(Number);
  return major > 27 || (major === 27 && minor >= 3);
}

export const liveActivityHere: boolean = isMacCatalyst ? macShowsLiveActivities(Platform.Version) : !isDesktop;

/**
 * Whether the system brings the Live Activity up at a time given ahead, with
 * the app closed — what "Show from" needs on Apple's devices: iOS 26, and the
 * Mac wherever it has them at all.
 */
export const liveActivityCanWait: boolean =
  Platform.OS === 'ios' && liveActivityHere && (isMacCatalyst || Number.parseInt(String(Platform.Version), 10) >= 26);

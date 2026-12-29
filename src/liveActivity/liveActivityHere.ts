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

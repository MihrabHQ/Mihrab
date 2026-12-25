/**
 * The player behind `engine.ts` on iPhone, iPad and the Mac: our own
 * (ios/PrayerApp/MihrabPlayer.swift, behind the same `mihrabPlayer.ts`
 * Android has).
 *
 * react-native-track-player, which played until 2.48, is still in the build
 * and only one of the two is ever set up. A build can be run on it, once, to
 * compare:
 *
 *   xcrun simctl launch booted <bundle id> -MihrabOwnPlayer NO
 */
import { Settings } from 'react-native';
import LibraryPlayer, { useProgress as useLibraryProgress } from 'react-native-track-player';
import mihrabPlayer, { ownPlayerAvailable, useOwnProgress } from './mihrabPlayer';
import type { AudioPlayer, Progress } from './playerTypes';

function refused(): boolean {
  try {
    const v = Settings.get('MihrabOwnPlayer');
    return v === false || v === 0 || v === 'NO' || v === '0';
  } catch {
    return false;
  }
}

const own = ownPlayerAvailable && !refused();

export const player = (own ? mihrabPlayer : LibraryPlayer) as unknown as AudioPlayer;
export const useProgress: (updateInterval?: number) => Progress = own ? useOwnProgress : useLibraryProgress;
/** The player itself starts and ends each ayah where its track says; else seams.ts does. */
export const joinsInPlayer = own;

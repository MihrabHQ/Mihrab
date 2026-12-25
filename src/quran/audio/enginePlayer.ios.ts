/**
 * The player behind `engine.ts` on iPhone, iPad and the Mac.
 *
 * There are two, and only one is ever set up: react-native-track-player,
 * which plays today, and our own (ios/PrayerApp/MihrabPlayer.swift, behind
 * the same `mihrabPlayer.ts` Android has), switched off until it has been
 * lived with. To run a build on it, once:
 *
 *   xcrun simctl launch booted <bundle id> -MihrabOwnPlayer YES
 *
 * (an argument of the launch is a user default for that launch), or for good
 * on a device: `defaults write <bundle id> MihrabOwnPlayer -bool YES`, from
 * Xcode's scheme, or `Settings.set({ MihrabOwnPlayer: true })` in a debugger.
 */
import { Settings } from 'react-native';
import LibraryPlayer, { useProgress as useLibraryProgress } from 'react-native-track-player';
import mihrabPlayer, { ownPlayerAvailable, useOwnProgress } from './mihrabPlayer';
import type { AudioPlayer, Progress } from './playerTypes';

function asked(): boolean {
  try {
    const v = Settings.get('MihrabOwnPlayer');
    return v === true || v === 1 || v === 'YES' || v === '1';
  } catch {
    return false;
  }
}

const own = ownPlayerAvailable && asked();

export const player = (own ? mihrabPlayer : LibraryPlayer) as unknown as AudioPlayer;
export const useProgress: (updateInterval?: number) => Progress = own ? useOwnProgress : useLibraryProgress;
/** The player itself starts and ends each ayah where its track says; else seams.ts does. */
export const joinsInPlayer = own;

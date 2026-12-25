/**
 * The player behind `engine.ts` in the browser and on Windows and Linux: the
 * stand-in that goes by react-native-track-player's name there. iPhone, iPad
 * and the Mac have `enginePlayer.ios.ts`, Android `enginePlayer.android.ts`,
 * and the library is in no Android build.
 */
import LibraryPlayer, { useProgress as useLibraryProgress } from 'react-native-track-player';
import type { AudioPlayer, Progress } from './playerTypes';

export const player = LibraryPlayer as unknown as AudioPlayer;
export const useProgress: (updateInterval?: number) => Progress = useLibraryProgress;
/** The starts and ends of the ayahs are kept from JavaScript (seams.ts). */
export const joinsInPlayer = false;

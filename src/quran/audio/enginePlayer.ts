/**
 * The player behind `engine.ts` on iPhone, iPad and the Mac — and, by the
 * stand-in of the same name, in the browser and on Windows and Linux:
 * react-native-track-player. Android's is `enginePlayer.android.ts`, and the
 * library is in no Android build.
 */
import LibraryPlayer, { useProgress as useLibraryProgress } from 'react-native-track-player';
import type { AudioPlayer, Progress } from './playerTypes';

export const player = LibraryPlayer as unknown as AudioPlayer;
export const useProgress: (updateInterval?: number) => Progress = useLibraryProgress;

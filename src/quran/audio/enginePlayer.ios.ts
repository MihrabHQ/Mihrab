/** The player behind `engine.ts` on iPhone, iPad and the Mac: our own, on AVQueuePlayer (ios/PrayerApp/MihrabPlayer.swift). */
import mihrabPlayer, { useOwnProgress } from './mihrabPlayer';
import type { AudioPlayer, Progress } from './playerTypes';

export const player = mihrabPlayer as unknown as AudioPlayer;
export const useProgress: (updateInterval?: number) => Progress = useOwnProgress;
/** The player itself starts and ends each ayah where its track says. */
export const joinsInPlayer = true;

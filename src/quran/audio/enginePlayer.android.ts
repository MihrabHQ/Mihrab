/** The player behind `engine.ts` on Android: our own, on Media3 (docs/media3-player-plan.md). */
import mihrabPlayer, { useOwnProgress } from './mihrabPlayer';
import type { AudioPlayer, Progress } from './playerTypes';

export const player = mihrabPlayer as unknown as AudioPlayer;
export const useProgress: (updateInterval?: number) => Progress = useOwnProgress;
/** The player itself starts and ends each ayah where its track says (MihrabPlaybackService.kt). */
export const joinsInPlayer = true;

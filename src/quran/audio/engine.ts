/**
 * The audio engine: the one place the app meets the player.
 *
 * Everything that plays recitation — the listen logic in `playback.ts`, the
 * joins in `seams.ts`, the remote buttons in `PlaybackService.ts`, the
 * progress hook — imports the player from here and nowhere else.
 *
 * The player behind it is the platform's (`enginePlayer.ts`,
 * `enginePlayer.ios.ts`, `enginePlayer.android.ts`), and nothing that imports this file knows or
 * asks which it has: the words are our own (`playerTypes.ts`), and the
 * second player was written to the first one's shape.
 *
 * Keep it a pass-through: no logic belongs here.
 */
import { player } from './enginePlayer';

export * from './playerTypes';
export { useProgress, joinsInPlayer } from './enginePlayer';
export default player;

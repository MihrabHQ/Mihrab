/**
 * The audio engine: the one place the app meets the library that plays.
 *
 * Everything that plays recitation — the listen logic in `playback.ts`, the
 * joins in `seams.ts`, the remote buttons in `PlaybackService.ts`, the
 * progress hook — imports the player from here and nowhere else.
 *
 * Two players stand behind it (docs/media3-player-plan.md):
 *
 *  - react-native-track-player: iOS, iPadOS and the Mac, and Android
 *    builds that have not switched;
 *  - our own on Media3 (`mihrabPlayer.ts`): Android builds whose native
 *    side says so (`res/values/player.xml`).
 *
 * The names, enums and types are the library's either way — the second
 * player was written to the first one's shape — so nothing that imports
 * this file knows or asks which it has.
 *
 * Keep it a pass-through: no logic belongs here.
 */
import LibraryPlayer, { useProgress as useLibraryProgress } from 'react-native-track-player';
import mihrabPlayer, { ownPlayerEnabled, useOwnProgress } from './mihrabPlayer';

export * from 'react-native-track-player';

const OWN = ownPlayerEnabled();

const TrackPlayer = (OWN ? mihrabPlayer : LibraryPlayer) as typeof LibraryPlayer;
export default TrackPlayer;

export const useProgress = (OWN ? useOwnProgress : useLibraryProgress) as typeof useLibraryProgress;

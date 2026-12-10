/**
 * The audio engine: the one place the app meets the library that plays.
 *
 * Everything that plays recitation — the listen logic in `playback.ts`, the
 * joins in `seams.ts`, the remote buttons in `PlaybackService.ts`, the
 * progress hook — imports the player from here and nowhere else. Today both
 * platforms get react-native-track-player unchanged. Android is moving to a
 * player of our own on Media3 (docs/media3-player-plan.md); when it does,
 * this file is where the two part, and nothing that imports it changes.
 *
 * Keep it a pass-through: no logic belongs here.
 */
export { default } from 'react-native-track-player';
export * from 'react-native-track-player';

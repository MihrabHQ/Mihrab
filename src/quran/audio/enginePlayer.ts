/**
 * The player behind `engine.ts` in the browser and on Windows and Linux: one
 * <audio> element and a queue (desktop/web/shims/player.js, which the bundler
 * finds by this name). iPhone, iPad and the Mac have `enginePlayer.ios.ts`,
 * Android `enginePlayer.android.ts`.
 */
import webPlayer, { useProgress as useWebProgress } from 'mihrab-web-player';
import type { AudioPlayer, Progress } from './playerTypes';

export const player: AudioPlayer = webPlayer;
export const useProgress: (updateInterval?: number) => Progress = useWebProgress;
/** The starts and ends of the ayahs are kept from JavaScript (seams.ts). */
export const joinsInPlayer = false;

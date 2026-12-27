/** desktop/web/shims/player.js, under the name the bundler gives it (desktop/rspack.config.js). */
declare module 'mihrab-web-player' {
  const player: import('./playerTypes').AudioPlayer;
  export default player;
  export function useProgress(updateInterval?: number): import('./playerTypes').Progress;
}

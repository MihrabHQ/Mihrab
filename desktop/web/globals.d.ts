/** What the desktop's and the browser's page have that TypeScript cannot know of. */

/** Set by the build (rspack.config.js, DefinePlugin). */
declare const __MIHRAB_WEB_BASE__: string;
declare const __MIHRAB_WEB_VERSION__: string;
declare const __webpack_public_path__: string;

declare module '*.ttf' {
  const url: string;
  export default url;
}

interface Window {
  /** The way to the computer: the preload's in Electron, webapp/bridge.js's in a browser, nothing in a bare page. */
  mihrabDesktop?: any;
  __mihrabInstallPrompt?: any;
  /** For the tests, and for a look in the console. */
  __mihrabTables?: unknown;
  __mihrabStore?: unknown;
}

interface Element {
  isContentEditable?: boolean;
}

interface Navigator {
  /** Chromium's. */
  connection?: any;
  /** Safari's: opened from the Home Screen. */
  standalone?: boolean;
}

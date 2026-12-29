/**
 * The small native modules: constants and one-liners the phones answer
 * natively, answered here from the preload's app info or the browser.
 */
import { desktop } from '../shims/desktop';
import { playNotificationSound, stopNotificationSound, isNotificationSoundPlaying } from './notificationSound';

const info = () => desktop()?.app.info ?? { version: '0.0.0', platform: 'web', locale: navigator.language };

export const AppVersion = {
  get versionName() {
    return info().version;
  },
  get buildNumber() {
    return String(info().buildNumber ?? '');
  },
  getConstants() {
    return { versionName: this.versionName, buildNumber: this.buildNumber };
  },
};

/** `deviceName` is what sync calls this computer: its host name. */
export const PrayerBuildInfo = {
  distribution: 'desktop',
  get deviceName() {
    return info().hostname ?? undefined;
  },
  getConstants() {
    return { distribution: 'desktop', deviceName: this.deviceName };
  },
};

/** The display kept on: Electron's powerSaveBlocker. A browser has none. */
export const MihrabKeepAwake = {
  activate() {
    void desktop()?.power.keepAwake(true);
  },
  deactivate() {
    void desktop()?.power.keepAwake(false);
  },
};

export const SecureRandom = {
  async bytes(count) {
    const buf = new Uint8Array(count);
    crypto.getRandomValues(buf);
    let s = '';
    for (const b of buf) s += String.fromCharCode(b);
    return btoa(s);
  },
};

export const MihrabClipboard = {
  async setString(text) {
    const d = desktop();
    if (d) await d.clipboard.write(text);
    else await navigator.clipboard.writeText(text);
    return true;
  },
  async getString() {
    const d = desktop();
    return d ? d.clipboard.read() : navigator.clipboard.readText();
  },
};

/**
 * Whether the computer's clock shows 24-hour time. Asked of the computer where
 * it says (Windows' own time format, Linux's LC_TIME), then of its region: the
 * page's language is not it — English on a computer set to Sweden read
 * "11:55 AM" beside a clock at 11:55. A browser has the language alone.
 */
function reads24Hour() {
  const said = info().clock24;
  if (typeof said === 'boolean') return said;
  try {
    const parts = new Intl.DateTimeFormat(info().clockLocale || undefined, { hour: 'numeric' }).resolvedOptions();
    if (typeof parts.hourCycle === 'string') return parts.hourCycle === 'h23' || parts.hourCycle === 'h24';
    return parts.hour12 === false;
  } catch {
    return null;
  }
}

export const SystemClock = {
  get is24Hour() {
    return reads24Hour();
  },
  getConstants: () => ({ is24Hour: reads24Hour() }),
  readIs24Hour: async () => reads24Hour(),
};

export const I18nManager = {
  get localeIdentifier() {
    const i = info();
    return (i.preferredLanguages && i.preferredLanguages[0]) || i.locale || navigator.language;
  },
};

export const RateApp = {
  requestReview() {
    void desktop()?.app.openExternal('https://github.com/MihrabHQ/Mihrab');
  },
};

/**
 * AdhanPlayer: every adhan here already plays in the page (see
 * notificationSound.js); this is the same player under the name the app's
 * stop / preview / dismiss paths call.
 */

export const AdhanPlayer = {
  play: async name => {
    await playNotificationSound(name);
    return true;
  },
  playPath: async path => {
    await playNotificationSound(path);
    return true;
  },
  stop: async () => {
    stopNotificationSound();
  },
  isPlaying: async () => isNotificationSoundPlaying(),
};

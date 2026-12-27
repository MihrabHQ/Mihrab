/**
 * What the first render needs, read as the bundle starts and not once the
 * root has mounted: the settings, the kept sky, Today's settled sizes and the
 * day bar's words (boot/launchReads.ts), and the reader's language put on.
 *
 * All of it is in hand some ten milliseconds in, before the root's first
 * render. Asked for in an effect of the settings provider, it came after that
 * render: the whole app was drawn once with the default settings, for nobody,
 * and again with the reader's.
 */
import { Platform } from 'react-native';
import { getInstalledAppVersionLabel } from '../appVersion';
import { applyReaderLanguage } from '../i18n/readerLanguage';
import { primeTimezoneShift } from '../prayer/timezoneShift';
import { methodCurrencyReady } from '../providers/methodCurrency';
import { primeDayWords } from '../screens/home/dayWordsMemory';
import { primeTodayLayout } from '../screens/home/todayLayoutMemory';
import { loadSettings } from '../settings/storage';
import type { PrayerAppSettings } from '../settings/types';
import { restoreSkyTheme, setSkyVariant } from '../theme/skyTheme';
import { setCountryMemory } from '../utils/countryAt';
import { print53 } from '../utils/print53';
import { LAUNCH_KEYS, launchKeep, launchReadNow, primeLaunchReads } from './launchReads';

/** The country of the last place asked about, by the place's print and the build whose outlines said so. */
function rememberCountry(): void {
  // A print of a place is for a store no backup takes (hooks/keptDay.ts).
  if (Platform.OS !== 'android') return;
  const printOf = (latitude: number, longitude: number) => print53(`${getInstalledAppVersionLabel()}|${latitude}|${longitude}`);
  // The first place asked about is the reader's own; the saved ones that follow are not kept over it.
  let first = true;
  setCountryMemory({
    get: (latitude, longitude) => {
      if (!first) return null;
      const [print, code, onLand] = launchReadNow(LAUNCH_KEYS.country)?.split('|') ?? [];
      if (print !== printOf(latitude, longitude)) return null;
      first = false;
      return { code: code || null, onLand: onLand === '1' };
    },
    put: (latitude, longitude, at) => {
      if (first) launchKeep(LAUNCH_KEYS.country, `${printOf(latitude, longitude)}|${at.code ?? ''}|${at.onLand ? 1 : 0}`);
      first = false;
    },
  });
}

let loading: Promise<PrayerAppSettings> | null = null;
let loaded: PrayerAppSettings | null = null;

/** Start it, or join the one under way. */
export function loadForLaunch(): Promise<PrayerAppSettings> {
  if (loading) return loading;
  primeLaunchReads();
  rememberCountry();
  // The clocks' record: asked for now, so the first load's check does not
  // queue behind the cache's reads (prayer/timezoneShift.ts).
  primeTimezoneShift();
  const mine = Promise.all([loadSettings(), restoreSkyTheme(), primeTodayLayout(), primeDayWords()]).then(async ([settings]) => {
    // The Sky theme's colours and the reader's language before the first
    // render that shows either.
    setSkyVariant(settings.skyVariant);
    await applyReaderLanguage(settings).catch(() => {});
    // And the correction lists in force, which a kept day is held to (hooks/keptDay.ts).
    await methodCurrencyReady().catch(() => {});
    if (loading === mine) loaded = settings;
    return settings;
  });
  loading = mine;
  return mine;
}

/**
 * The settings, if they are in hand, for the window now mounting. Once: a
 * later window of the same process reads them again, as they are then.
 */
export function takeLaunchSettings(): PrayerAppSettings | null {
  const settings = loaded;
  if (settings) forgetLaunchLoad();
  return settings;
}

/** The load has been used. */
export function forgetLaunchLoad(): void {
  loading = null;
  loaded = null;
}

/**
 * THE AUTHORITIES' HIJRI CALENDARS, from mihrab-methods' feed.
 *
 * `hijri.json` on its main, beside the certification record the app already
 * reads: each authority's printed month starts, kept current by a job, and
 * the calendars themselves (`feedCalendars.ts`). Fetched as the announced
 * corrections are (`overrides.ts`): at most every few hours, the newest by
 * `updated` adopted, the last one kept on the phone. A file that does not
 * parse is ignored whole; a calendar that does not hold is dropped alone.
 */
import AsyncStorage from '../storage/appStorage';
import { HIJRI_CALENDARS_URL, HIJRI_CALENDARS_POLL_MS } from '../config/datasets';
import { httpUserAgent } from '../config/httpIdentity';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { hijriFeedUpdated, setHijriFeed } from './calendar';
import { parseHijriFeed, type HijriFeed } from './feedCalendars';
import { reapplyHijriCalendarSettings } from './calendarSetting';
import { updatedMs } from './overridesFile';

const CACHE_KEY = 'hijri.calendars.v1';
const CHECKED_KEY = 'hijri.calendars.v1.checkedAt';

/** Adopt a feed newer than the one in force (the bundled copy, at first). */
function adopt(file: HijriFeed | null): boolean {
  if (!file) return false;
  const inForce = hijriFeedUpdated();
  if (inForce && updatedMs(file.updated) <= updatedMs(inForce)) return false;
  setHijriFeed(file);
  // Automatic may now find a calendar for the reader's source.
  reapplyHijriCalendarSettings();
  return true;
}

/** The downloaded copy, if newer than the bundled one. Cheap; call at start. */
export async function loadCachedHijriFeed(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (raw) adopt(parseHijriFeed(JSON.parse(raw)));
  } catch {
    /* the bundled copy stands */
  }
}

let inFlight: Promise<boolean> | null = null;

/**
 * Ask the feed, at most once per poll interval (forced: now). Resolves to
 * true when a newer file was adopted. Calls that overlap share one request.
 */
export function refreshHijriFeed(force = false): Promise<boolean> {
  if (!inFlight) {
    inFlight = refresh(force).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

async function refresh(force: boolean): Promise<boolean> {
  try {
    if (!force) {
      const last = Number(await AsyncStorage.getItem(CHECKED_KEY));
      const age = Date.now() - last;
      // A clock set back (age < 0) asks now rather than waiting it out.
      if (Number.isFinite(age) && age >= 0 && age < HIJRI_CALENDARS_POLL_MS) return false;
    }
    const res = await fetchWithRetry(
      HIJRI_CALENDARS_URL,
      { headers: { 'User-Agent': httpUserAgent('Islamic prayer app; hijri') } },
      { maxAttempts: 2, baseDelayMs: 800, timeoutMs: 7000 },
    );
    await AsyncStorage.setItem(CHECKED_KEY, String(Date.now()));
    if (!res.ok) return false;
    const raw = await res.json();
    const file = parseHijriFeed(raw);
    if (!file) return false;
    const adopted = adopt(file);
    if (adopted) await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(raw));
    return adopted;
  } catch {
    return false;
  }
}

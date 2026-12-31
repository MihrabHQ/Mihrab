/**
 * The room between two sheets nobody asked for.
 *
 * Each of them is shown once in a phone's life: the alerts that are off
 * (HomeFeaturesOffer), the Sky theme, Instagram, what the mushaf can do
 * (QuranFeaturesOffer), and how to keep Mihrab Web close. Today kept them to
 * one a launch, but three launches can be one afternoon, the mushaf's knew
 * nothing of Today's, and in a browser two could open at once. So every one
 * asks here as it is about to open: after one, the next is not for three
 * days, whichever page it is on. One that is told to wait is not answered
 * and not lost; it asks again at a later launch.
 *
 * What's new is not held back, since it is the update's own word, but it is
 * a sheet all the same, and gives the page a day after it. (A day and not
 * three: with a release every few days the others would never come.)
 *
 * Not here: what is a question about today (Ramadan's start) or about
 * something that went wrong (a crash report). Those cannot wait.
 */
import AsyncStorage from '../storage/appStorage';
import { quiet } from '../utils/quiet';

/** No offer before this time (ms since epoch). */
export const OFFER_GAP_KEY = 'mihrab.offers.notBefore.v1';
const DAY = 24 * 60 * 60 * 1000;
export const AFTER_OFFER_MS = 3 * DAY;
export const AFTER_NEWS_MS = DAY;

/** This launch's own word, ahead of the storage: two that ask together are answered one after the other. */
let here = 0;

/** Whether an offer has to wait. A time further off than any gap is a clock that was put back, and holds nobody. Pure. */
export function offerTooSoon(notBefore: number, now: number): boolean {
  return now < notBefore && notBefore - now <= AFTER_OFFER_MS;
}

async function stored(): Promise<number> {
  const at = Number(await AsyncStorage.getItem(OFFER_GAP_KEY).catch(() => null));
  return Number.isFinite(at) ? at : 0;
}

function hold(until: number): void {
  here = until;
  AsyncStorage.setItem(OFFER_GAP_KEY, String(until)).catch(e => quiet('home/offerGap', e));
}

/** Asked by a sheet as it is about to open. True: it may, and the next one waits. */
export async function claimOffer(now: number = Date.now()): Promise<boolean> {
  const before = await stored();
  // Read after the wait, and nothing awaited from here on.
  const until = Math.max(here, before);
  if (offerTooSoon(until, now)) return false;
  hold(now + AFTER_OFFER_MS);
  return true;
}

/** What's new was shown: a day to the page before anything else. */
export async function noteNewsShown(now: number = Date.now()): Promise<void> {
  const before = await stored();
  // Read after the wait, and nothing awaited from here on.
  const until = Math.max(here, before);
  if (!offerTooSoon(until, now + AFTER_NEWS_MS)) hold(now + AFTER_NEWS_MS);
}

/** Tests only. */
export function _resetOfferGap(): void {
  here = 0;
}

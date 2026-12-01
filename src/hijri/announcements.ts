/**
 * RAMADAN AND EID ANNOUNCEMENTS, from the server
 * (docs/ramadan-excused-plan.md §4.10).
 *
 * Someone who never answers the two Ramadan questions still gets the right
 * first day and the right Eid, once the authority they follow has announced
 * it and the phone has been online since. The whole file is downloaded and
 * matched here, so nothing about the user — not the location, not the
 * authority — leaves the phone.
 *
 * The downloaded copy is kept on this device (AsyncStorage) and handed to
 * the Hijri layer (`setHijriAnnouncements`); the authority in force comes
 * from the setting and the location (`applyAnnouncementSettings`). The
 * layer merges both with the user's own answers (`effectiveMonthStarts`).
 * Nothing is ever written into the user's answers: a corrected or withdrawn
 * entry reaches the phone at its next fetch.
 *
 * No copy is bundled with a build: an announcement is a fact of one
 * evening, and a phone that has never fetched has nothing to follow.
 */
import AsyncStorage from '../storage/appStorage';
import {
  HIJRI_ANNOUNCEMENTS_POLL_MS,
  HIJRI_ANNOUNCEMENTS_URL,
  HIJRI_ANNOUNCEMENTS_WATCH_MS,
} from '../config/datasets';
import { httpUserAgent } from '../config/httpIdentity';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { resolveCoordsFromSettings } from '../settings/effectiveProvider';
import type { PrayerAppSettings } from '../settings/types';
import { setHijriAnnouncementAuthority, setHijriAnnouncements } from './calendar';
import { tabularGregorianToHijri } from './convert';
import { resolveAnnouncementAuthority } from './authorities';
import { parseAnnouncements } from './announcementsFile';

export const ANNOUNCEMENTS_CACHE_KEY = 'hijri.announcements.v1';
export const ANNOUNCEMENTS_CHECKED_KEY = 'hijri.announcements.v1.checkedAt';

/** The authority in force, from the setting and the location in the settings. */
export function applyAnnouncementSettings(
  settings: Pick<
    PrayerAppSettings,
    | 'hijriAnnouncementAuthority'
    | 'locationMode'
    | 'manualLatitude'
    | 'manualLongitude'
    | 'lastFetchedLatitude'
    | 'lastFetchedLongitude'
  >,
): void {
  setHijriAnnouncementAuthority(
    resolveAnnouncementAuthority(
      settings.hijriAnnouncementAuthority,
      resolveCoordsFromSettings(settings as PrayerAppSettings),
    ),
  );
}

/** Adopt a downloaded file; true when it was readable. */
function adopt(raw: unknown, now: Date): boolean {
  const file = parseAnnouncements(raw, tabularGregorianToHijri(now).year);
  if (!file) return false;
  setHijriAnnouncements(file.announcements);
  return true;
}

/** The downloaded copy. Cheap; call at start, beside the corrections'. */
export async function loadCachedAnnouncements(now: Date = new Date()): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(ANNOUNCEMENTS_CACHE_KEY);
    if (raw) adopt(JSON.parse(raw), now);
  } catch {
    /* none followed until the next fetch */
  }
}

/**
 * Whether a check is due: every `HIJRI_ANNOUNCEMENTS_POLL_MS`, or every
 * `HIJRI_ANNOUNCEMENTS_WATCH_MS` while `watching` — an evening a question
 * would be asked and the followed authority has not announced yet. A clock
 * set back (the last check "in the future") asks now. Pure.
 */
export function announcementCheckDue(
  lastChecked: number,
  now: number,
  watching: boolean,
): boolean {
  if (!Number.isFinite(lastChecked) || lastChecked <= 0) return true;
  const age = now - lastChecked;
  if (age < 0) return true;
  return age >= (watching ? HIJRI_ANNOUNCEMENTS_WATCH_MS : HIJRI_ANNOUNCEMENTS_POLL_MS);
}

let inFlight: Promise<boolean> | null = null;

/**
 * Ask the server when a check is due (forced: now). Resolves to true when
 * a readable file was adopted. Overlapping calls share one request.
 */
export function refreshAnnouncements(
  opts: { force?: boolean; watching?: boolean } = {},
): Promise<boolean> {
  if (!inFlight) {
    inFlight = refresh(opts.force === true, opts.watching === true).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

async function refresh(force: boolean, watching: boolean): Promise<boolean> {
  try {
    if (!force) {
      const last = Number(await AsyncStorage.getItem(ANNOUNCEMENTS_CHECKED_KEY));
      if (!announcementCheckDue(last, Date.now(), watching)) return false;
    }
    const res = await fetchWithRetry(
      HIJRI_ANNOUNCEMENTS_URL,
      { headers: { 'User-Agent': httpUserAgent('Islamic prayer app; hijri') } },
      { maxAttempts: 2, baseDelayMs: 800, timeoutMs: 7000 },
    );
    await AsyncStorage.setItem(ANNOUNCEMENTS_CHECKED_KEY, String(Date.now()));
    if (!res.ok) return false;
    const raw: unknown = await res.json();
    if (!adopt(raw, new Date())) return false;
    await AsyncStorage.setItem(ANNOUNCEMENTS_CACHE_KEY, JSON.stringify(raw));
    return true;
  } catch {
    return false;
  }
}

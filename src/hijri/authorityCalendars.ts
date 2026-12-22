/**
 * The authorities whose own Hijri calendar the app follows: the month starts
 * each prints in its timetables, taken from them by the data jobs and
 * published in data/hijri/v1/overrides.json (`authorities`). On its own
 * module so that the file's parser and the calendar can both import it.
 *
 *   habous     Morocco, the Ministry of Habous: a timetable per Hijri month
 *   ummalqura  Saudi Arabia, Umm al-Qura: the year's table, day by day
 *
 * One is added here only once its data job publishes its months: a
 * calendar the app names must be the authority's own printed dates.
 */
export type AuthorityCalendarId = 'habous' | 'ummalqura';

export const AUTHORITY_CALENDAR_IDS: readonly AuthorityCalendarId[] = ['habous', 'ummalqura'];

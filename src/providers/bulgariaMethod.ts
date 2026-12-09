/**
 * Bulgaria — the Grand Mufti's Office's timetable, as its times are
 * computed.
 *
 * The Office prints one table, computed for Sofia, and gives forty-seven
 * other towns as whole minutes on it. It is a reference town's table with
 * the sun taken once a day (`townTable.ts`):
 *
 *   • the day's sun is taken at 11h UT of the day before (thirteen hours
 *     before the date begins by Universal Time);
 *   • Fajr at 18°, a minute earlier; sunrise 7 minutes earlier, Dhuhr 5
 *     later, Asr 4 later, Maghrib 7 later; Isha at 17° with no margin; each
 *     to the nearest minute.
 *
 * This gives the Office's minute for about 98 % of the table; every other
 * time is a single minute away.
 *
 * The table is made once and printed again every year (revision 2): the
 * Office's page names no year, and the Internet Archive's captures of it
 * from 2023, 2024 and 2025 are 2026's table to the minute, day of the year
 * for day of the year — in the leap year 2024, the 1st of April (day 92)
 * prints 2026's 2nd of April. So the sun is always 2026's, on the same day
 * of the year (`BULGARIA_SUN_YEAR`); a year's own sun would put the
 * reprinted table a fifth of its times off within a year.
 *
 * From MihrabHQ/mihrab-methods, revision 2.
 */
import { townTableRawMinutes, townTableTimes, type TownTable, type TownTableInstants, type TownTableMinutes } from './townTableMethod';

/** Sofia's table. */
export const BULGARIA_TABLE: TownTable = {
  lat: 42.708,
  lon: 23.3219,
  sunAt: -13 / 24,
  margins: { fajr: -1, sunrise: -7, dhuhr: 5, asr: 4, maghrib: 7, isha: 0 },
};

export type BulgariaInstants = TownTableInstants;

/** The year whose sun the reprinted table is computed with. */
export const BULGARIA_SUN_YEAR = 2026;

const DAY_MS = 86_400_000;

/** Sofia's table for a date of this year: the sun of the same day of the year in BULGARIA_SUN_YEAR. */
export function bulgariaTableFor(year: number): TownTable {
  // the same day of the year: as many days on from BULGARIA_SUN_YEAR's 1 January as the date is from its own
  const years = (Date.UTC(BULGARIA_SUN_YEAR, 0, 1) - Date.UTC(year, 0, 1)) / DAY_MS;
  return { ...BULGARIA_TABLE, sunAt: BULGARIA_TABLE.sunAt + years };
}

/** The times before rounding, minutes past 00:00 UT of the civil date (month 0-based), for the town whose point has this longitude. */
export function bulgariaRawMinutes(longitude: number, year: number, month: number, day: number, asrShadow = 1): TownTableMinutes {
  return townTableRawMinutes(bulgariaTableFor(year), longitude, year, month, day, asrShadow);
}

/** The Office's times for the civil date (month 0-based) in the town whose point has this longitude, each on the minute it prints. */
export function bulgariaTimes(longitude: number, year: number, month: number, day: number, asrShadow = 1): BulgariaInstants {
  return townTableTimes(bulgariaTableFor(year), longitude, year, month, day, asrShadow);
}

/**
 * How many of the days ahead go by before one with a Ramadan notice in it:
 * the question on the 29th, a day's fast, suhoor, the odd nights, the fasts
 * to make up. Those are planned three days ahead, by the app, from what the
 * reader has recorded by then; so the prayer alerts Android registers without
 * the app (alertPlan.ts) end before them, and the app is started.
 *
 * Asked with nothing recorded and a fast to make up: a day too many here only
 * means that the app is started, as it always was.
 */
import { planRamadanAlerts } from '../ramadan/ramadanAlertPlan';
import { ramadanRows } from '../ramadan/ramadanSettings';
import type { TimingsMap } from '../types/prayer';
import { addDays } from '../utils/prayerTimes';
import type { RamadanAlertSettings } from './ramadanAlerts';

export function daysBeforeRamadanNotice(s: RamadanAlertSettings, days: readonly TimingsMap[], base: Date): number {
  const opts = { confirmEdges: s.ramadanConfirmEdges, rows: ramadanRows(s.hijriUserMonthStarts) };
  const switches = {
    ask: s.ramadanAskNotify && s.ramadanConfirmEdges,
    fastLog: s.ramadanFastLogAlert,
    suhoor: s.ramadanSuhoorAlert,
    suhoorLeadMinutes: s.ramadanSuhoorLeadMinutes,
    oddNight: s.ramadanOddNightAlert,
    makeUp: s.fastMakeUpReminder,
    makeUpHour: s.fastingReminderHour,
  };
  const at = days.findIndex((day, i) => {
    const baseDate = addDays(base, i);
    return planRamadanAlerts({ now: baseDate, week: [day], baseDate, opts, switches, fastState: () => 'blank', owed: 1 }).length > 0;
  });
  return at < 0 ? days.length : at;
}

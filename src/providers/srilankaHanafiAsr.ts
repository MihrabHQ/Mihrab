/**
 * The ACJU's Hanafi Asr, held to its table: the table prints both Asrs, the
 * main correction list is for the Shafi'i one, and this list
 * (`data/srilankaExtraCorrections.json`, a copy of mihrab-methods'
 * `data/corrections/srilanka.extra.json`, certified on its own, and a newer
 * certified one from the live feed: `extraCorrections.ts`) moves the few
 * Hanafi Asrs the method puts a minute off the printed one. The table is the
 * same every year by the month and the day, and so is the list: it is written
 * for one year and read for any other by the month and the day.
 */
import { extraListInForce, onExtraCorrectionsChange } from './extraCorrections';

let index: Map<string, Map<string, number>> | null = null;
onExtraCorrectionsChange(a => {
  if (a === 'srilanka') index = null;
});

function load(): Map<string, Map<string, number>> {
  if (index) return index;
  index = new Map();
  for (const [point, entries] of Object.entries(extraListInForce('srilanka').points)) {
    const byDate = new Map<string, number>();
    for (const e of entries) {
      const [date = '', key, step] = e.split(' ');
      if (key === 'asr') byDate.set(date.slice(5), Number(step));
    }
    index.set(point, byDate);
  }
  return index;
}

/** The minutes to add to the method's Hanafi Asr at a zone's point on a date (month 0-based): -1, 0 or +1. */
export function srilankaHanafiAsrCorrection(lat: number, lon: number, month: number, day: number): number {
  const monthDay = `${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return load().get(`${lat.toFixed(3)},${lon.toFixed(3)}`)?.get(monthDay) ?? 0;
}

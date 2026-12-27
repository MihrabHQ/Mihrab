/**
 * Wifaqul Ulama's Shafi'i Asr, held to its timetables: the timetables print
 * both Asrs, the main correction list is for the Hanafi one, and this list
 * (`data/wifaqExtraCorrections.json`, a copy of mihrab-methods'
 * `data/corrections/wifaq.extra.json`, certified on its own, and a newer
 * certified one from the live feed: `extraCorrections.ts`) moves the few
 * Shafi'i Asrs the method puts a minute off the printed one. Outside the
 * dates it covers it moves nothing: the method alone, which is never more
 * than a minute off.
 */
import { extraListInForce, onExtraCorrectionsChange } from './extraCorrections';

let index: Map<string, Map<string, number>> | null = null;
onExtraCorrectionsChange(a => {
  if (a === 'wifaq') index = null;
});

function load(): Map<string, Map<string, number>> {
  if (index) return index;
  index = new Map();
  for (const [point, entries] of Object.entries(extraListInForce('wifaq').points)) {
    const byDate = new Map<string, number>();
    for (const e of entries) {
      const [date = '', key, step] = e.split(' ');
      if (key === 'asr') byDate.set(date, Number(step));
    }
    index.set(point, byDate);
  }
  return index;
}

/** The minutes to add to the method's Shafi'i Asr at a town's point on a date (month 0-based): -1, 0 or +1. */
export function wifaqShafiiAsrCorrection(lat: number, lon: number, year: number, month: number, day: number): number {
  const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return load().get(`${lat.toFixed(3)},${lon.toFixed(3)}`)?.get(date) ?? 0;
}

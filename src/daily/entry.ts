/**
 * What each way into the card editor hands it (docs/daily-cards-plan.md §4.5).
 *
 * The day's ayah and its unit are stored in the Ḥafṣ count; the editor
 * takes the reader's own numbers (§1.7), so the unit goes through
 * `unitInRiwayah` here. From the reader, the ayah is already in the
 * reader's numbers and carries no day's area: those cards have no
 * Recommended row.
 */
import { DAILY_AREAS, DAILY_IDS, dailyHadithId } from '../hadith/daily';
import { anyAyahOfTheDay, dailyAyahPick, dailyAyahUnit } from '../quran/dailyAyah';
import type { RiwayahId } from '../quran/riwayat';
import { unitInRiwayah } from './riwayahUnit';
import type { CardSubject } from './types';

/** The ayah of the day as a card: its whole unit, in the reader's riwāyah, with its area and scene. */
export function dailyAyahCardSubject(riwayah: RiwayahId, date: Date = new Date()): CardSubject {
  const pick = dailyAyahPick(date);
  if (!pick) {
    // No signed-off list yet: the day's ayah by the old rule, alone, with no area.
    const ref = anyAyahOfTheDay(date);
    const u = unitInRiwayah(riwayah, ref.surah, ref.ayah, ref.ayah);
    return { kind: 'ayah', surah: ref.surah, from: u.from, to: u.to };
  }
  const { from, to } = dailyAyahUnit(pick);
  const u = unitInRiwayah(riwayah, pick.s, from, to);
  return { kind: 'ayah', surah: pick.s, from: u.from, to: u.to, daily: { area: pick.area, ...(pick.scene ? { scene: pick.scene } : {}) } };
}

/** The hadith of the day as a card, with its subject area, or null while the list is empty. */
export function dailyHadithCardSubject(date: Date = new Date()): CardSubject | null {
  const id = dailyHadithId(date);
  if (!id) return null;
  const at = DAILY_IDS.indexOf(id.slice(2));
  const area = DAILY_AREAS.length === DAILY_IDS.length ? DAILY_AREAS[at] : undefined;
  return { kind: 'hadith', id, ...(area ? { daily: { area } } : {}) };
}

/** Any ayah from the reader's menu: its own numbers, no day's area. */
export function readerAyahCardSubject(surah: number, from: number, to: number = from): CardSubject {
  return { kind: 'ayah', surah, from, to };
}

/** Any hadith from the reader. */
export function readerHadithCardSubject(id: string): CardSubject {
  return { kind: 'hadith', id };
}

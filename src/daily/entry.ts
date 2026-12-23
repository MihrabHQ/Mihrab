/**
 * What each way into the card editor hands it (docs/daily-cards-plan.md §4.5).
 *
 * The day's ayah and its unit are stored in the Ḥafṣ count; the editor
 * takes the reader's own numbers (§1.7), so the unit goes through
 * `unitInRiwayah` here. From the reader, the ayah is already in the
 * reader's numbers and carries no day's area: nothing in the picker is put
 * first for those cards.
 */
import { DAILY_AREAS, DAILY_IDS, dailyHadithId } from '../hadith/daily';
import { anyAyahOfTheDay, dailyAyahPick, dailyAyahUnit, type DailyAyahPick } from '../quran/dailyAyah';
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
  return { kind: 'ayah', surah: pick.s, from: u.from, to: u.to, daily: { area: pick.area, anchor: pick.a, ...(pick.scene ? { scene: pick.scene } : {}) } };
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

/**
 * The tafsir editions a daily card offers: those whose commentary's ayat,
 * joined with the pick's unit, stay within the cap (§1.1, D1). Any card that
 * is not the day's (no pick) offers them all.
 */
export function offeredTafsirEditions<E extends { id: string }>(pick: DailyAyahPick | undefined, editions: readonly E[]): E[] {
  return pick ? editions.filter(e => dailyAyahUnit(pick, e.id).offered) : [...editions];
}

/**
 * The ayat a card shows: those asked for, or, with the tafsir on, the union
 * with the group the chosen edition explains together, in the reader's
 * numbers (§1.1, §1.7). The video shows the same ayat as its card.
 */
export function cardUnitFor(
  asked: CardSubject,
  pick: DailyAyahPick | undefined,
  opts: { tafsirOn: boolean; editionId: string; riwayah: RiwayahId },
): CardSubject {
  if (asked.kind !== 'ayah' || !pick || !opts.tafsirOn) return asked;
  const u = dailyAyahUnit(pick, opts.editionId);
  if (!u.offered) return asked;
  const r = unitInRiwayah(opts.riwayah, asked.surah, u.from, u.to);
  return r.from === asked.from && r.to === asked.to ? asked : { ...asked, from: r.from, to: r.to };
}

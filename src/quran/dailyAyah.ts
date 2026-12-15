/**
 * The ayah of the day (docs/daily-cards-plan.md §1).
 *
 * ── FROM A HAND-PICKED LIST ───────────────────────────────────────────
 *
 * It was a date-seeded pick over all 6,236 ayat, which could open someone's
 * day on a ruling, a battle, or half a sentence. It is now drawn from
 * `daily-list.json`: ayat a person chose because each reads correctly on
 * its own, with the ayat that complete its meaning (its UNIT), and reads
 * well to someone who is not Muslim. The list is written by
 * `scripts/quran/daily-list.js` from `scripts/quran/daily-picks.json`, and
 * only that file decides.
 *
 * ── THE SAME DAY FOR EVERYONE ─────────────────────────────────────────
 *
 * The day's place in the list comes from the cycle the hadith of the day
 * uses (`src/daily/cycle.ts`): every pick once per cycle, in an order
 * shuffled by the cycle's number, two days running in different areas.
 * Nothing is stored, and the time of day does not matter, so the Quran
 * screen's card and a notification scheduled for that date agree.
 *
 * ── UNTIL THE LIST HAS PICKS ──────────────────────────────────────────
 *
 * An empty list gives the old pick over the whole Quran, unchanged, so this
 * can ship before the picking is done without changing what anyone sees.
 *
 * Numbering is Ḥafṣ (Kufan) throughout. A card in another riwāyah maps it
 * through `src/daily/riwayahUnit.ts`.
 */
import { dailyIndex, dayNumber } from '../daily/cycle';
import LIST from './daily-list.json';
import { SURAHS } from './quran';

/** One pick, Ḥafṣ numbering. */
export type DailyAyahPick = {
  s: number;
  /** The anchor: the day's ayah. */
  a: number;
  /** The consecutive ayat that complete it, where more than the anchor alone. */
  unit?: readonly [number, number];
  area: string;
  /** A background category chosen for this ayah, ahead of its area's pairing. */
  scene?: string;
  /** Tafsir editions that explain more ayat together than `unit`: edition id → its group. */
  groups?: Readonly<Record<string, readonly [number, number]>>;
};

/** The longest unit a card shows (D1). An edition whose union is longer is not offered that day. */
export const MAX_UNIT = 5;

const PICKS = LIST.picks as unknown as readonly DailyAyahPick[];
const PICK_AREAS: readonly string[] = PICKS.map(p => p.area);

/** Whether a person has signed the list off (docs/daily-cards-plan.md D7). */
export const DAILY_AYAH_REVIEWED: boolean = LIST.reviewed === true;

/** The pick for a calendar day, or null while the list is empty. */
export function dailyAyahPick(date: Date = new Date(), picks: readonly DailyAyahPick[] = PICKS): DailyAyahPick | null {
  if (!picks.length) return null;
  const areas = picks === PICKS ? PICK_AREAS : picks.map(p => p.area);
  const at = dailyIndex(dayNumber(date.getFullYear(), date.getMonth() + 1, date.getDate()), picks.length, areas);
  return picks[at] ?? null;
}

/**
 * The ayat a card shows for a pick, in Ḥafṣ numbering.
 *
 * With a tafsir edition: that edition's commentary is shown beside the ayat
 * it explains, so where it explains more than the pick's unit the card
 * shows the union. `offered` is false where the union is over MAX_UNIT; the
 * editor then does not offer that edition for that day.
 */
export function dailyAyahUnit(pick: DailyAyahPick, editionId?: string): { from: number; to: number; offered: boolean } {
  let [from, to] = pick.unit ?? [pick.a, pick.a];
  const g = editionId ? pick.groups?.[editionId] : undefined;
  if (g) {
    from = Math.min(from, g[0]);
    to = Math.max(to, g[1]);
  }
  return { from, to, offered: to - from + 1 <= MAX_UNIT };
}

/** The old pick over the whole Quran: what an empty list gives. Kept exactly as it was. */
export function anyAyahOfTheDay(date: Date = new Date()): { surah: number; ayah: number } {
  const seed = date.getFullYear() * 372 + date.getMonth() * 31 + (date.getDate() - 1);
  // Multiplicative hash → stable pseudo-uniform pick.
  const idx = Math.abs((seed * 2654435761) % 6236);
  let remaining = idx;
  for (const s of SURAHS) {
    if (remaining < s.ayahCount) return { surah: s.number, ayah: remaining + 1 };
    remaining -= s.ayahCount;
  }
  return { surah: 1, ayah: 1 };
}

/**
 * The verse of the day, as the Quran screen and the ayah-of-the-day
 * notification have always asked for it: the anchor of the day's pick, or
 * the old pick while the list is empty.
 */
export function verseOfTheDayRef(date: Date = new Date()): { surah: number; ayah: number } {
  const pick = dailyAyahPick(date);
  return pick ? { surah: pick.s, ayah: pick.a } : anyAyahOfTheDay(date);
}

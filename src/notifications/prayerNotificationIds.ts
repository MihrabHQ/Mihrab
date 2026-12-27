/**
 * The ids of the prayer alerts: written, and read back.
 */
import { DARURI_KEYS, localYmd, type DaruriKey } from '../prayer/daruriTimes';

/** Sunrise + the two night times are not salāh: default sound, no adhan, no
 *  journal action. The predicate lives in types/prayer beside the list, so
 *  every path that has to ask asks the same question — this file used to own
 *  the only copy, and the mute task did not have one. */

/** The days a second-time schedule can reach: today and the cached week. */
export function daruriDatesFrom(base: Date): string[] {
  const out: string[] = [];
  for (let i = 0; i < 8; i++) {
    const d = new Date(base);
    d.setDate(d.getDate() + i);
    out.push(localYmd(d));
  }
  return out;
}

/**
 * The id of an end-of-window notification, carrying the prayers it covers.
 *
 * The keys are IN THE ID on purpose. Ẓuhr and ʿAṣr expire together at
 * Maghrib and are therefore one notification, so when only one of them is
 * logged the right move is not to cancel it but to redraw it naming the
 * other — and the code that does that runs from a journal write, in a
 * background handler that has no prayer times and no schedule in front of
 * it. Everything it needs is the instant and the keys, and both are here.
 */
/** An iqamah alert's id: under the prayer prefix, so the keep/cancel diff manages it with the rest. */
export function iqamahAlertId(ms: number, name: string): string {
  return `${PRAYER_NOTIFICATION_ID_PREFIX}iqamah-${ms}-${name}`;
}

export function daruriEndId(ms: number, keys: readonly DaruriKey[]): string {
  return `${PRAYER_NOTIFICATION_ID_PREFIX}daruri-end-${ms}-${keys.join('+')}`;
}

/** Read an end-of-window id back. Null for anything else. */
export function parseDaruriEndId(
  id: string,
): { ms: number; keys: DaruriKey[] } | null {
  const m = new RegExp(
    `^${PRAYER_NOTIFICATION_ID_PREFIX}daruri-end-(\\d+)-(.+)$`,
  ).exec(id);
  if (!m) return null;
  const keys = (m[2] ?? '')
    .split('+')
    .filter((k): k is DaruriKey =>
      (DARURI_KEYS as readonly string[]).includes(k),
    );
  return keys.length ? { ms: Number(m[1]), keys } : null;
}

/** Read a boundary (start) alert id back. Null for anything else. */
export function parseDaruriStartId(
  id: string,
): { ms: number; key: DaruriKey } | null {
  const m = new RegExp(
    `^${PRAYER_NOTIFICATION_ID_PREFIX}daruri-(\\d+)-(\\w+)$`,
  ).exec(id);
  if (!m) return null;
  const key = m[2] ?? '';
  return (DARURI_KEYS as readonly string[]).includes(key)
    ? { ms: Number(m[1]), key: key as DaruriKey }
    : null;
}

/** Prefix used for all prayer-time and pre-prayer trigger notification IDs.
 *  Used to identify "ours" vs other notifications (e.g. the adhan preview)
 *  in the diff-based cancellation pass.
 */
export const PRAYER_NOTIFICATION_ID_PREFIX = 'pt-';

/**
 * What this device has already asked or shown, per Ramadan
 * (docs/ramadan-excused-plan.md §4.3). Device-local on purpose: it is about
 * this screen having asked, not about the user's record, and it never
 * travels with sync or a backup (`__tests__/syncCompleteness.test.ts`).
 *
 * Plain storage: there is nothing in it but years and times.
 */
import AsyncStorage from '../storage/appStorage';
import { quiet } from '../utils/quiet';

export const RAMADAN_ASKED_KEY = '@mihrab/ramadan/asked.v1';

export type RamadanAsked = {
  /** Hijri years whose start question has carried the Imsak choice. */
  imsakAsked: number[];
  /** Hijri year → ISO time the Eid screen was shown (T9). */
  eidShownAt: Record<string, string>;
  /** Hijri year → ISO time the after-Eid summary was dismissed (T9). */
  summaryShownAt: Record<string, string>;
  /** Hijri years in which the odd-nights reminder was offered and answered. */
  oddAsked: number[];
};

const EMPTY: RamadanAsked = { imsakAsked: [], eidShownAt: {}, summaryShownAt: {}, oddAsked: [] };

function isoMap(v: unknown): Record<string, string> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (/^\d{4}$/.test(k) && typeof x === 'string') out[k] = x;
  }
  return out;
}

export function coerceRamadanAsked(v: unknown): RamadanAsked {
  if (!v || typeof v !== 'object') return { ...EMPTY };
  const r = v as Record<string, unknown>;
  return {
    imsakAsked: Array.isArray(r.imsakAsked)
      ? r.imsakAsked.filter((y): y is number => Number.isInteger(y)).slice(-10)
      : [],
    eidShownAt: isoMap(r.eidShownAt),
    summaryShownAt: isoMap(r.summaryShownAt),
    oddAsked: Array.isArray(r.oddAsked)
      ? r.oddAsked.filter((y): y is number => Number.isInteger(y)).slice(-10)
      : [],
  };
}

export async function readRamadanAsked(): Promise<RamadanAsked> {
  try {
    const raw = await AsyncStorage.getItem(RAMADAN_ASKED_KEY);
    return raw ? coerceRamadanAsked(JSON.parse(raw)) : { ...EMPTY };
  } catch (quietError) {
    quiet('ramadan/ramadanAsked', quietError);
    return { ...EMPTY };
  }
}

export async function updateRamadanAsked(
  change: (cur: RamadanAsked) => RamadanAsked,
): Promise<RamadanAsked> {
  const next = coerceRamadanAsked(change(await readRamadanAsked()));
  try {
    await AsyncStorage.setItem(RAMADAN_ASKED_KEY, JSON.stringify(next));
  } catch (quietError) {
    quiet('ramadan/ramadanAsked', quietError);
  }
  return next;
}

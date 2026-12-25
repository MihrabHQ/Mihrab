/**
 * Runtime mushaf font registration — v2.8.0.
 *
 * The font-rendered mushaf needs one font per page (QPC v2: one glyph = one
 * word), and all 604 are downloaded rather than bundled, so they cannot be
 * declared at build time. Both platforms can register a font file at runtime;
 * this is the typed wrapper plus the slot pool that keeps that bounded.
 *
 * ## Why slots
 *
 * React Native caches a typeface per `fontFamily` string and never evicts it.
 * If we addressed fonts as "QCF2001"…"QCF2604", reading the whole mushaf in
 * one sitting would pin 604 typefaces in memory. Instead a small ring of slot
 * families ("MihrabMushaf0"…) is reused: a slot is re-registered with a
 * different page's file when it is recycled, which releases the previous
 * typeface. Pages that are currently mounted are pinned so a slot can never be
 * repurposed out from under a page that is still on screen — that would show
 * another page's words in this page's shape.
 *
 * The pool is deliberately much larger than the pager's mounted window (5), so
 * fast swiping never has to wait on a re-registration, and a page swiped back
 * to is usually still resident.
 */
import { Platform } from 'react-native';
import NativeMushafFont from './specs/NativeMushafFont';
import { nativeModule } from './nativeModule';

type MushafFontNative = {
  registerFont(family: string, path: string): Promise<string>;
  isValidFont(path: string): Promise<boolean>;
};

const native = (nativeModule(NativeMushafFont, 'MushafFont') as MushafFontNative | undefined);

/** Whether the platform module is present (false in tests / old builds). */
export const mushafFontAvailable = native != null;

export const FONT_SLOT_COUNT = 23;

const slotFamily = (slot: number): string => `MihrabMushaf${slot}`;

type SlotState = {
  /** Page currently registered in this slot, or null when never used. */
  page: number | null;
  /** Monotonic counter for LRU. */
  used: number;
  /** Non-zero while a mounted page is drawing with this slot. */
  pins: number;
  /**
   * On iOS the family name comes from the font file itself, so the usable
   * `fontFamily` is whatever registration reported — not the slot name.
   */
  family: string;
  /**
   * False between claiming the slot and the platform accepting the file.
   * Drawing with the family before then would fall back to a system face and
   * render the page's private-use codepoints as tofu.
   */
  ready: boolean;
};

const slots: SlotState[] = Array.from({ length: FONT_SLOT_COUNT }, (_, i) => ({
  page: null,
  used: 0,
  pins: 0,
  family: slotFamily(i),
  ready: false,
}));

let clock = 0;
const byPage = new Map<number, number>(); // page → slot index
const inFlight = new Map<number, Promise<string | null>>();

/** The slot that holds this page's font, if one does. */
function slotOf(page: number): SlotState | undefined {
  const i = byPage.get(page);
  const slot = i === undefined ? undefined : slots[i];
  return slot?.page === page ? slot : undefined;
}

function pickSlot(): number | null {
  let best: number | null = null;
  let bestUsed = Infinity;
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (s === undefined) continue;
    if (s.pins > 0) continue;
    if (s.page == null) return i; // prefer a virgin slot
    if (s.used < bestUsed) {
      bestUsed = s.used;
      best = i;
    }
  }
  return best;
}

/**
 * Make `page`'s font available and return the `fontFamily` to draw it with.
 * Resolves `null` when the font cannot be registered (missing file, platform
 * module absent) so the caller can fall back to the image renderer.
 */
export async function acquirePageFont(
  page: number,
  path: string,
): Promise<string | null> {
  if (!native) return null;

  const pending = inFlight.get(page);
  if (pending) return pending;

  const existing = slotOf(page);
  if (existing?.ready) {
    existing.used = ++clock;
    return Promise.resolve(existing.family);
  }

  const slot = pickSlot();
  if (slot == null) {
    // Every slot pinned — impossible while the pool comfortably exceeds the
    // pager's mounted window, but never block rendering on it.
    console.warn('mushafFont: no free slot for page', page);
    return Promise.resolve(null);
  }

  // Claim the slot NOW, before the first await. The reader loads three pages
  // at once; if the claim waited for registration to come back, every one of
  // them would pick the same free slot and the last registration would win —
  // and since all page fonts share the same codepoints, the losing pages
  // would silently draw ANOTHER page's words in their own line structure.
  const previous = slots[slot]?.page;
  if (previous != null) byPage.delete(previous);
  slots[slot] = {
    page,
    used: ++clock,
    pins: 0,
    family: slotFamily(slot),
    ready: false,
  };
  byPage.set(page, slot);

  const task = (async (): Promise<string | null> => {
    try {
      const family = await native.registerFont(slotFamily(slot), path);
      // Another page may have taken the slot while we waited (only possible
      // if this page unmounted); don't clobber its family in that case.
      const mine = slots[slot];
      if (mine?.page === page) {
        mine.family = family || slotFamily(slot);
        mine.ready = true;
        return mine.family;
      }
      return null;
    } catch (e) {
      console.warn(`mushafFont: register failed for page ${page}`, e);
      const mine = slots[slot];
      if (mine?.page === page) {
        mine.page = null;
        byPage.delete(page);
      }
      return null;
    } finally {
      inFlight.delete(page);
    }
  })();

  inFlight.set(page, task);
  return task;
}

/** Synchronous lookup — the family for a page whose font is already loaded. */
export function loadedPageFont(page: number): string | null {
  const slot = slotOf(page);
  if (!slot?.ready) {
    return null;
  }
  slot.used = ++clock;
  return slot.family;
}

/** Keep `page`'s slot from being recycled while the page is mounted. */
export function pinPageFont(page: number): void {
  const slot = slotOf(page);
  if (slot) slot.pins += 1;
}

export function unpinPageFont(page: number): void {
  const slot = slotOf(page);
  if (slot) {
    slot.pins = Math.max(0, slot.pins - 1);
  }
}

/**
 * Register a font OUTSIDE the slot pool, under a name of its own.
 *
 * For a face that belongs to a whole muṣḥaf rather than to a page — the
 * IndoPak font — and so is never recycled. Resolves to the family the
 * platform will actually draw with: on Android that is the name asked
 * for, on iOS it is whatever the font file calls itself, so a caller
 * must draw with the answer and not with `family`. Null when the module
 * is absent or the file is refused.
 */
export async function registerNamedFont(
  family: string,
  path: string,
): Promise<string | null> {
  if (!native) return null;
  try {
    const registered = await native.registerFont(family, path);
    return registered || family;
  } catch (e) {
    console.warn('mushafFont: could not register', family, e);
    return null;
  }
}

/** Does the platform consider this file a usable font? (download validation) */
export async function isValidFontFile(path: string): Promise<boolean> {
  if (!native) return false;
  try {
    return await native.isValidFont(path);
  } catch {
    return false;
  }
}

/** Test/diagnostics only. */
export function _resetFontSlots(): void {
  for (let i = 0; i < slots.length; i++) {
    slots[i] = {
      page: null,
      used: 0,
      pins: 0,
      family: slotFamily(i),
      ready: false,
    };
  }
  byPage.clear();
  inFlight.clear();
  clock = 0;
}

export const _fontSlotDebug = () => ({
  platform: Platform.OS,
  slots: slots.map(s => ({ page: s.page, pins: s.pins, family: s.family })),
});

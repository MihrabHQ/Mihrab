/**
 * The plan by the page: portions cut at the pages' edges, and joined again within them.
 */
import { hifzPieces, sameHifzCell } from './hifzPages';
import { mergeRemovals, removedAfter } from './quranState';
import type { Removal } from './quranTypes';
import { type HifzPortion, type HifzState, addDays } from './hifzModel';

/**
 * Portions on the page scale: any that crosses a page or a surah is cut
 * there (`hifzPieces`). What was marked while a portion could be a whole
 * surah — al-Baqarah as one — becomes a portion a page.
 *
 * DETERMINISTIC, because two devices will each do it to the same portion
 * before they sync: the first piece keeps the portion's id, the others
 * take `id.1`, `id.2`…, and every piece is stamped one past the portion's
 * own stamp — so both arrive at the same portions, and either outranks
 * the uncut copy. Each piece keeps the schedule and the recitations; the
 * due dates are laid one a day across the portion's interval, so forty-
 * eight pages due "in 30 days" do not all fall on one morning.
 */
export function splitToPages(portions: readonly HifzPortion[]): HifzPortion[] {
  let changed = false;
  const out: HifzPortion[] = [];
  for (const p of portions) {
    const pieces = hifzPieces(p.start, p.end);
    if (pieces.length <= 1) {
      out.push(p);
      continue;
    }
    changed = true;
    const spread = Math.max(1, p.interval);
    pieces.forEach((piece, k) => {
      out.push({
        ...p,
        id: k === 0 ? p.id : `${p.id}.${k}`,
        start: piece.start,
        end: piece.end,
        due: addDays(p.due, k % spread),
        updatedAt: p.updatedAt + 1,
      });
    });
  }
  if (!changed) return portions as HifzPortion[];
  // A piece id already held (cut on another device, then edited there)
  // keeps its newest copy.
  const byId = new Map<string, HifzPortion>();
  for (const p of out) {
    const have = byId.get(p.id);
    if (!have || p.updatedAt > have.updatedAt) byId.set(p.id, p);
  }
  return [...byId.values()].sort((a, b) => a.start - b.start);
}

/**
 * Portions that share a cell of the grid and touch are one portion. They
 * are never left apart by marking (`markPiece` joins them); they are found
 * apart only when the grid itself has moved under them — a crumb that was
 * a portion of its own while the scale was the bare page.
 *
 * DETERMINISTIC like the cut: the earliest keeps its id and takes the
 * whole stretch, the sooner due date and the shorter interval of them
 * (the weaker schedule: nothing is recited later for having been joined),
 * stamped one past the newest of them. The others are REMOVED with a
 * tombstone dated at their own stamp, so a device still holding one drops
 * it on the next merge instead of joining it all over again — and a copy
 * recited since, stamped later, survives its tombstone and is joined anew
 * with what it learned.
 */
function joinWithinCells(portions: readonly HifzPortion[]): { portions: HifzPortion[]; absorbed: Removal[] } {
  const sorted = [...portions].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  const out: HifzPortion[] = [];
  const absorbed: Removal[] = [];
  for (const p of sorted) {
    const keep = out[out.length - 1];
    if (keep && p.start <= keep.end + 1 && sameHifzCell(keep.start, p.start) && sameHifzCell(keep.start, p.end)) {
      out[out.length - 1] = {
        ...keep,
        end: Math.max(keep.end, p.end),
        due: p.due < keep.due ? p.due : keep.due,
        interval: Math.min(keep.interval, p.interval),
        memorisedAt: Math.min(keep.memorisedAt, p.memorisedAt),
        updatedAt: Math.max(keep.updatedAt, p.updatedAt) + 1,
      };
      absorbed.push({ id: p.id, at: p.updatedAt });
    } else out.push(p);
  }
  return { portions: absorbed.length > 0 ? out : (portions as HifzPortion[]), absorbed };
}

/**
 * The live portions, on the grid. The removals are applied on both sides
 * of the cut: before it, so a portion removed whole does not come back as
 * its pages (they would carry ids no removal names); after it, so a page
 * taken away since the cut stays away.
 */
export function pageScaled(portions: readonly HifzPortion[], removed: readonly Removal[]): { portions: HifzPortion[]; removed: Removal[] } {
  const gone = (list: readonly Removal[]) => (p: HifzPortion) => removedAfter(list, p.id, p.updatedAt);
  const cut = splitToPages(portions.filter(p => !gone(removed)(p))).filter(p => !gone(removed)(p));
  const joined = joinWithinCells(cut);
  const all = joined.absorbed.length > 0 ? mergeRemovals([...removed], joined.absorbed) : [...removed];
  return {
    portions: joined.portions.filter(p => !gone(all)(p)).sort((a, b) => a.start - b.start),
    removed: all,
  };
}

export function onPageScale(state: HifzState): HifzState {
  const next = pageScaled(state.portions, state.removed ?? []);
  const same =
    next.portions.length === state.portions.length &&
    next.portions.every((p, k) => p === state.portions[k]) &&
    next.removed.length === (state.removed ?? []).length;
  if (same) return state;
  return { ...state, portions: next.portions, ...(next.removed.length > 0 ? { removed: next.removed } : {}) };
}

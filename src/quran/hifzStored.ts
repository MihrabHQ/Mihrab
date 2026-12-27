/**
 * The hifz plan as it is kept: read back with care, and two devices' made one.
 */
import { TOTAL_AYAHS } from './ayahIndex';
import { mergeRemovals } from './quranState';
import type { Removal } from './quranTypes';
import {
  type HifzReview,
  type HifzPortion,
  type HifzState,
  HIFZ_REV,
  HIFZ_DEFAULT_CAP,
  HIFZ_MIN_CAP,
  HIFZ_MAX_CAP,
  HIFZ_MAX_BUDGET,
  REVIEWS_KEPT,
  MISSED_KEPT,
  dayOf,
} from './hifzModel';
import { pageScaled } from './hifzPageScale';

// ── Storage and sync ─────────────────────────────────────────────────

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function coercePortion(v: unknown): HifzPortion | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id) return null;
  const start = r.start, end = r.end;
  if (typeof start !== 'number' || typeof end !== 'number' || !Number.isInteger(start) || !Number.isInteger(end)) return null;
  if (start < 1 || end < start || end > TOTAL_AYAHS) return null;
  const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
  const memorisedAt = num(r.memorisedAt, 0);
  const updatedAt = num(r.updatedAt, memorisedAt);
  const interval = Math.max(1, Math.min(HIFZ_MAX_CAP, Math.round(num(r.interval, 1))));
  const due = typeof r.due === 'string' && DAY_RE.test(r.due) ? r.due : dayOf(memorisedAt || 0);
  const reviews: HifzReview[] = [];
  if (Array.isArray(r.reviews)) {
    for (const x of r.reviews) {
      const rv = x as Record<string, unknown>;
      if (!rv || typeof rv !== 'object') continue;
      if (typeof rv.at !== 'number' || !Number.isFinite(rv.at)) continue;
      if (rv.grade !== 'again' && rv.grade !== 'fine' && rv.grade !== 'fluent') continue;
      reviews.push({ at: rv.at, grade: rv.grade });
    }
  }
  const missed = Array.isArray(r.missed)
    ? r.missed.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= start && x <= end).slice(0, MISSED_KEPT)
    : [];
  return {
    id: r.id,
    start,
    end,
    memorisedAt,
    updatedAt,
    interval,
    due,
    reviews: reviews.slice(-REVIEWS_KEPT),
    ...(missed.length > 0 ? { missed } : {}),
    ...(typeof r.laidAt === 'number' && Number.isFinite(r.laidAt) && r.laidAt > updatedAt ? { laidAt: r.laidAt } : {}),
  };
}

/** A blob's Hifz, or null when it holds none; shapes it cannot read are dropped. */
export function coerceHifz(raw: unknown): HifzState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const portions = (Array.isArray(r.portions) ? r.portions : []).map(coercePortion).filter((p): p is HifzPortion => p !== null);
  const removedRaw = mergeRemovals(
    (Array.isArray(r.removed) ? r.removed : [])
      .filter((x): x is Removal => !!x && typeof x === 'object' && typeof (x as Removal).id === 'string' && typeof (x as Removal).at === 'number')
      .map(x => ({ id: x.id, at: x.at })),
    [],
  );
  const scaled = pageScaled(portions, removedRaw);
  const live = scaled.portions;
  const removed = scaled.removed;
  const cap =
    typeof r.cap === 'number' && Number.isInteger(r.cap) && r.cap >= HIFZ_MIN_CAP && r.cap <= HIFZ_MAX_CAP ? r.cap : undefined;
  const laid = r.laid === 1 || r.laid === 2 ? r.laid : undefined;
  const pausedAt = typeof r.pausedAt === 'string' && DAY_RE.test(r.pausedAt) ? r.pausedAt : undefined;
  const rev = r.rev === HIFZ_REV ? HIFZ_REV : undefined;
  const dayList = Array.isArray(r.days)
    ? [...new Set(r.days.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
    : [];
  const days = dayList.length > 0 && dayList.length < 7 ? dayList : undefined;
  const budget =
    typeof r.budget === 'number' && Number.isFinite(r.budget)
      ? Math.max(0.5, Math.min(HIFZ_MAX_BUDGET, Math.round(r.budget * 2) / 2))
      : undefined;
  const prefsUpdatedAt = typeof r.prefsUpdatedAt === 'number' && r.prefsUpdatedAt > 0 ? r.prefsUpdatedAt : undefined;
  if (live.length === 0 && removed.length === 0 && cap === undefined && budget === undefined && laid === undefined && days === undefined && pausedAt === undefined) return null;
  return {
    portions: live,
    ...(removed.length > 0 ? { removed } : {}),
    ...(cap !== undefined ? { cap } : {}),
    ...(budget !== undefined ? { budget } : {}),
    ...(days !== undefined ? { days } : {}),
    ...(pausedAt !== undefined ? { pausedAt } : {}),
    ...(laid !== undefined ? { laid } : {}),
    ...(prefsUpdatedAt !== undefined ? { prefsUpdatedAt } : {}),
    ...(rev !== undefined ? { rev } : {}),
  };
}

/**
 * Two devices' Hifz as one: a portion's newest copy wins by id (ties keep
 * the local), a removal beats a copy older than it, and the preferences
 * follow their stamp. `mergeHifz(a, a)` is `a`, and the result is the same
 * whichever side is local when no stamps tie.
 */
export function mergeHifz(local: HifzState | undefined, incoming: HifzState | undefined): HifzState | undefined {
  if (!local) return incoming;
  if (!incoming) return local;
  // A tie keeps the local copy — unless only the incoming one was written
  // by a build that knows everything this one does: then it is the fuller
  // of two copies of the same moment (the other has been through an older
  // build, which drops what it does not know).
  const theirsFuller = incoming.rev === HIFZ_REV && local.rev !== HIFZ_REV;
  const byId = new Map(local.portions.map(p => [p.id, p]));
  for (const p of incoming.portions) {
    const mine = byId.get(p.id);
    if (!mine || p.updatedAt > mine.updatedAt) {
      byId.set(p.id, p);
      continue;
    }
    if (p.updatedAt < mine.updatedAt) continue;
    // The same portion as the reader left it, on both: the copy whose
    // schedule the app moved last is the schedule (`HifzPortion.laidAt`).
    const theirs = p.laidAt ?? 0;
    const ours = mine.laidAt ?? 0;
    if (theirs > ours || (theirs === ours && theirsFuller)) byId.set(p.id, p);
  }
  const scaled = pageScaled([...byId.values()], mergeRemovals(local.removed ?? [], incoming.removed ?? []));
  const removed = scaled.removed;
  // A build before the 10- and 20-day cycles schedules to 30 days whatever
  // the cycle is: what it recited comes back within the cycle here.
  const theirsNewer =
    (incoming.prefsUpdatedAt ?? 0) > (local.prefsUpdatedAt ?? 0) ||
    (theirsFuller && (incoming.prefsUpdatedAt ?? 0) === (local.prefsUpdatedAt ?? 0));
  const cycle = (theirsNewer ? incoming.cap : local.cap) ?? HIFZ_DEFAULT_CAP;
  const portions = scaled.portions.map(p => (p.interval > cycle ? { ...p, interval: cycle } : p));
  const prefs = theirsNewer ? incoming : local;
  /**
   * `days` and `pausedAt` from a copy that could have written them. A
   * build before them rebuilds the preferences from the fields it knows,
   * so a cycle changed on such a device arrives newer and WITHOUT them —
   * which used to read as "every day" and "not paused": a pause ended in
   * silence, with everything behind. When the newer side lacks the mark
   * (`rev`) and the other has it, the two fields are the other side's.
   */
  const other = theirsNewer ? local : incoming;
  const knows = prefs.rev === HIFZ_REV || other.rev !== HIFZ_REV ? prefs : other;
  const rev = local.rev === HIFZ_REV || incoming.rev === HIFZ_REV ? HIFZ_REV : undefined;
  const prefsUpdatedAt = Math.max(local.prefsUpdatedAt ?? 0, incoming.prefsUpdatedAt ?? 0);
  return {
    portions,
    ...(removed.length > 0 ? { removed } : {}),
    ...(prefs.cap !== undefined ? { cap: prefs.cap } : {}),
    ...(prefs.budget !== undefined ? { budget: prefs.budget } : {}),
    ...(knows.days !== undefined ? { days: knows.days } : {}),
    ...(knows.pausedAt !== undefined ? { pausedAt: knows.pausedAt } : {}),
    // Laid out once is laid out, and told once is told: the further of the two.
    ...(Math.max(local.laid ?? 0, incoming.laid ?? 0) >= 1 ? { laid: Math.max(local.laid ?? 0, incoming.laid ?? 0) } : {}),
    ...(prefsUpdatedAt > 0 ? { prefsUpdatedAt } : {}),
    ...(rev !== undefined ? { rev } : {}),
  };
}

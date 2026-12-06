/**
 * The Hifz simulator (docs/hifz-revision-plan.md, R0).
 *
 * Plays a kind of reader through a year against `src/quran/hifz.ts` — what
 * they hold, how much a day they said they would recite, which days they
 * turn up, how often a page goes badly — and measures the day the app gave
 * them: how long a page waited, how even the days were, whether what was
 * asked for on a day sat together in the muṣḥaf.
 *
 * It only does what the app's own screens do: mark, read the day's
 * revision, record a recitation. So it measures the schedule the reader
 * would live with, not a model of it.
 */
import { ayahCount, ayahIndexOf } from '../../src/quran/ayahIndex';
import {
  addDays,
  daysBetween,
  EMPTY_HIFZ,
  isRecitationDay,
  markRange,
  markSurah,
  portionPages,
  portionSpan,
  reviewPortion,
  setDays,
  todaysRevision,
  type HifzGrade,
  type HifzState,
} from '../../src/quran/hifz';

export type Persona = {
  name: string;
  /** Whole surahs held from day 0, known long ago. */
  surahs?: number[];
  /** Stretches held from day 0: [surah, from, to]. */
  ranges?: Array<[number, number, number]>;
  /** A surah newly memorised every `every` days, from this list, in order. */
  learning?: { surahs: number[]; every: number };
  cap?: number;
  /** Pages a day; undefined leaves the app's default. */
  budget?: number;
  /** The weekdays the reader recites on, as told to the app. */
  weekdays?: number[];
  /** Whether the reader recites on day `d` (0-based). Default: every day. */
  attends?: (d: number) => boolean;
  /** Chance a page goes badly / very well. */
  again?: number;
  fluent?: number;
  days?: number;
};

export type Report = {
  name: string;
  pagesHeld: number;
  portions: number;
  /** Portions under a third of a page that are not a whole surah. */
  crumbs: number;
  /** Longest a page waited between two recitations, days (after the first cycle). */
  longestWait: number;
  meanDay: number;
  maxDay: number;
  /** Page-weighted share of a day's OLD-stock recitation that sat next to more of the same day's. */
  contiguity: number;
  /** Most separate runs asked for in one day. */
  maxRows: number;
  /** Portions still overdue on the last day. */
  backlog: number;
  bytes: number;
};

/** A small seeded generator: the same year every run. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const DAY0 = '2027-01-01';
const NOW0 = new Date(2027, 0, 1, 12).getTime();

export function simulate(p: Persona, hooks?: { prepare?: (s: HifzState, day: string, now: number) => HifzState }): Report {
  const days = p.days ?? 365;
  const r = rng(p.name.length * 7919 + 17);
  let s: HifzState = { ...EMPTY_HIFZ, ...(p.cap ? { cap: p.cap as never } : {}), ...(p.budget ? { budget: p.budget } : {}) };
  if (p.weekdays) s = setDays(s, p.weekdays, DAY0, NOW0);
  for (const n of p.surahs ?? []) s = markSurah(s, n, DAY0, NOW0, 'known');
  for (const [n, a, b] of p.ranges ?? []) s = markRange(s, ayahIndexOf(n, a), ayahIndexOf(n, b), DAY0, NOW0, 'known');
  if (hooks?.prepare) s = hooks.prepare(s, DAY0, NOW0);

  const last = new Map<string, string>();
  let longestWait = 0;
  let total = 0;
  let maxDay = 0;
  let attended = 0;
  let contig = 0;
  let contigOf = 0;
  let maxRows = 0;
  const cap = p.cap ?? 30;
  const queue = [...(p.learning?.surahs ?? [])];

  for (let d = 1; d <= days; d++) {
    const day = addDays(DAY0, d);
    const now = NOW0 + d * 864e5;
    if (p.learning && queue.length > 0 && d % p.learning.every === 0) {
      s = markSurah(s, queue.shift()!, day, now, 'learning');
    }
    if (p.attends && !p.attends(d)) continue;
    if (p.weekdays && !isRecitationDay(s, day)) continue;
    attended++;
    const done: Array<{ start: number; end: number; pages: number; old: boolean }> = [];
    for (let guard = 0; guard < 2000; guard++) {
      const next = todaysRevision(s, day).shown[0];
      if (!next) break;
      const x = r();
      const grade: HifzGrade = x < (p.again ?? 0.05) ? 'again' : x < (p.again ?? 0.05) + (p.fluent ?? 0.3) ? 'fluent' : 'fine';
      const before = last.get(next.id);
      if (before && d > cap + 5) longestWait = Math.max(longestWait, daysBetween(before, day));
      last.set(next.id, day);
      done.push({ start: next.start, end: next.end, pages: portionPages(next), old: next.interval >= cap });
      s = reviewPortion(s, next.id, grade, day, now + guard);
    }
    const pages = done.reduce((n, x) => n + x.pages, 0);
    total += pages;
    maxDay = Math.max(maxDay, pages);
    done.sort((a, b) => a.start - b.start);
    let rows = 0;
    done.forEach((x, i) => {
      const prev = done[i - 1];
      const nextOne = done[i + 1];
      const joinsPrev = prev != null && prev.end + 1 === x.start;
      const joinsNext = nextOne != null && x.end + 1 === nextOne.start;
      if (!joinsPrev) rows++;
      // The old stock is what is meant to come as a stretch; a weak page
      // on its way back is meant to come alone.
      if (x.old && done.filter(y => y.old).length > 1) {
        contigOf += x.pages;
        if (joinsPrev || joinsNext) contig += x.pages;
      }
    });
    maxRows = Math.max(maxRows, rows);
  }
  const lastDay = addDays(DAY0, days);
  // What is held and never came round at all counts as waiting since day 0.
  for (const q of s.portions) {
    const seen = last.get(q.id);
    if (!seen && daysBetween(dayKeyOf(q.memorisedAt), lastDay) > cap + 5) {
      longestWait = Math.max(longestWait, daysBetween(dayKeyOf(q.memorisedAt), lastDay));
    }
  }
  const crumbs = s.portions.filter(q => portionPages(q) < 1 / 3 - 1e-9 && !portionSpan(q).wholeSurah && !isSurahTailOfRange(q)).length;
  return {
    name: p.name,
    pagesHeld: round(s.portions.reduce((n, q) => n + portionPages(q), 0)),
    portions: s.portions.length,
    crumbs,
    longestWait,
    meanDay: round(total / Math.max(1, attended)),
    maxDay: round(maxDay),
    contiguity: contigOf > 0 ? round(contig / contigOf) : 1,
    maxRows,
    backlog: todaysRevision(s, lastDay).due.length,
    bytes: JSON.stringify(s).length,
  };
}

function dayKeyOf(ms: number): string {
  const d = new Date(ms);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}
/** A piece that is small because the READER marked a small stretch, not because a page cut it. */
function isSurahTailOfRange(q: { start: number; end: number }): boolean {
  const span = portionSpan(q as never);
  return span.from !== 1 && span.to !== ayahCount(span.surah) ? true : false;
}
const round = (n: number) => Math.round(n * 100) / 100;

const span = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** The readers of docs/hifz-revision-plan.md §2 that a schedule alone can be played for. */
export const PERSONAS: Persona[] = [
  { name: 'Beginner', surahs: span(105, 114) },
  { name: "Juz' Amma", surahs: span(78, 114), budget: 1 },
  { name: 'Learner', surahs: span(67, 114), learning: { surahs: [66, 65, 64, 63, 62, 61, 60, 59, 58], every: 14 } },
  { name: 'Half hafiz', surahs: span(1, 17) },
  { name: 'Full hafiz', surahs: span(1, 114) },
  { name: 'Full, weekly', surahs: span(1, 114), cap: 7, days: 120 },
  { name: 'Returner', surahs: span(46, 114), attends: d => d < 60 || d > 90 },
  { name: 'Irregular', surahs: span(67, 114), weekdays: [0, 2, 4, 6] },
  {
    name: 'Scattered',
    surahs: [36, 67],
    ranges: [[2, 1, 20], [2, 255, 257], [18, 1, 50]],
  },
];

export function table(rows: Report[]): string {
  const cols: Array<[keyof Report, string]> = [
    ['name', 'Reader'], ['pagesHeld', 'Pages'], ['portions', 'Portions'], ['crumbs', 'Crumbs'], ['longestWait', 'Longest wait'],
    ['meanDay', 'Mean day'], ['maxDay', 'Max day'], ['contiguity', 'Contiguity'], ['maxRows', 'Max rows'], ['backlog', 'Backlog'], ['bytes', 'Bytes'],
  ];
  const head = `| ${cols.map(c => c[1]).join(' | ')} |\n|${cols.map(() => '---').join('|')}|`;
  return `${head}\n${rows.map(x => `| ${cols.map(c => String(x[c[0]])).join(' | ')} |`).join('\n')}`;
}

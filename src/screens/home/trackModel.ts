/**
 * The Track look: the hero's sky band as a chart of the sky.
 *
 * ── WHAT IT DRAWS ─────────────────────────────────────────────────────
 *
 * The current hero already has the structure: a band of sky above the
 * countdown where the sun travels, an invisible horizon at the band's
 * foot that a rising or setting sun is cut by (skyModel's SUN_HORIZON_Y),
 * and the text under it. The Track look makes that structure visible
 * and takes the band. It draws, and nothing else:
 *
 *   the horizon      a hairline at the band's foot — altitude 0°
 *   the track        the sun's path, altitude over azimuth, TO SCALE,
 *                    from the reader's own coordinates — by night too
 *   the body         the sun where it is on that track — clipped by the
 *                    horizon when it is going under, an outline ON the
 *                    line when it is under, and by night, past the
 *                    chart's floor, an outline on the line moving from
 *                    Isha to Fajr by the clock
 *   the moon         where it is, in its phase, only while it is up
 *                    (`moon`); a landmark, not the timekeeper
 *   the ring         where the body will be at the next prayer: Dhuhr is
 *                    the top of the arc, Maghrib where the track meets
 *                    the horizon; Fajr, Isha and sunrise are under, so a
 *                    ring on the line
 *   the stretch      the part of the track from the body to the ring,
 *                    drawn stronger: the time left, to scale
 *
 * ── THE SCALE ─────────────────────────────────────────────────────────
 *
 * Vertical: one scale for the day, from the horizon (y = 1) to today's
 * peak altitude (y = 0), never less than TRACK_MIN_TOP degrees so a
 * winter arc stays low and does not fill the band like a summer one. A
 * Stockholm November arc peaks at 13° a third of the way up; a Nairobi
 * equinox fills it. Under the horizon nothing is drawn on the page: a
 * body or a ring that is under sits ON the line (`under`), where it is
 * in azimuth.
 *
 * Across: today's own span — the azimuths where the track enters and
 * leaves the chart, with a margin — not fixed east and west, so a June
 * sun that rises at 40° and a November one at 123° both fill the width.
 * South of the equator the reader faces north and azimuth is measured
 * from north, so east is on the right (as the engine already mirrors
 * the moon). Within TRACK_ZENITH_ABOVE of the zenith the azimuth flips
 * at transit and the body is placed across by its hour instead, which
 * is the current hero's `daylight` fraction.
 *
 * Circumpolar (the midnight sun): the track never meets the chart's
 * floor, so the whole circle is drawn, midnight at the edges and noon
 * in the middle. The polar night: the track is wholly under, so only
 * the horizon, the outline and the ring are seen.
 *
 * Pure functions throughout; `HeroTrack` only draws what `trackFrame`
 * returns. See docs/design (the "Hero: Track" plan) for the sketch.
 */
import { moonPosition, sunPosition, type SkyPosition } from './moon';
import { sure } from '../../utils/sure';

/** The chart's top is at least this high, degrees, so winter arcs stay low. */
export const TRACK_MIN_TOP = 45;
/** Peaks past this are placed across by the hour: the azimuth is degenerate at transit. */
export const TRACK_ZENITH_ABOVE = 75;
/** The chart's floor, degrees under the horizon: a body deeper is off the chart. */
export const TRACK_FLOOR = -20;
/** Degrees of margin beyond today's rising and setting azimuths. */
const SPAN_MARGIN = 10;
/** Minutes between samples of the track. */
export const TRACK_STEP_MINUTES = 5;

export type TrackKind = 'sun' | 'moon';

export type TrackPoint = {
  /** Across the band, 0–1. */
  x: number;
  /** Down the band, 0 at today's peak, 1 at the horizon; under the horizon it is 1. */
  y: number;
  /** Degrees above the horizon (negative under it). */
  altitude: number;
  /** True under the horizon: drawn on the line, dotted. */
  under: boolean;
  /** True between now and the next prayer: the stretch drawn stronger. */
  remaining: boolean;
  /** The sample's time, ms. */
  at: number;
};

/** A track point without the per-minute flag: the part that is the day's. */
export type TrackBase = Omit<TrackPoint, 'remaining'>;

export type TrackFrame = {
  kind: TrackKind;
  /**
   * The day's track, the same object for every minute of the same window
   * at the same place (`sampleTrack` keeps it): the drawing builds its
   * paths from this once, not once a minute. `points` is this with the
   * minute's `remaining` flags.
   */
  base: TrackBase[];
  /** The sampled track, in time order, only the samples on the chart (above TRACK_FLOOR). */
  points: TrackPoint[];
  /** The body now, or null when it is off the chart. */
  body: (TrackPoint & { azimuth: number }) | null;
  /** The next prayer, where the body will be then, or null when off the chart. */
  ring: TrackPoint | null;
  /** Today's peak altitude, degrees. */
  peak: number;
  /** The chart's top, degrees (TRACK_MIN_TOP or the peak). */
  top: number;
  /** True when the track never crosses the floor (the midnight sun). */
  circumpolar: boolean;
  /** True when placed across by the hour rather than the azimuth. */
  byHour: boolean;
  /**
   * Where across the body is when it is under the chart's floor (the
   * night's deep, past the twilights), 0–1, or null when it is on the
   * chart. The drawing that shows the depth (HeroTrack's `depth`) stands
   * it on the floor there.
   */
  deep: number | null;
  /** Where the body was at the interval's prayer (`prevAt`), or null. */
  start: TrackPoint | null;
  /** The night the body is crossing along the floor (with `deep`), or null. */
  night: TrackNight | null;
  /** The frame's moment and the next prayer's, ms: the drawing measures the stretch across the floor by them. */
  nowAt: number;
  nextAt: number | null;
  /**
   * On the sun's chart, the moon where it is while it is above the
   * horizon, or null. Every prayer on the chart is the sun's — Fajr and
   * Isha are its depth, Maghrib its setting — so the night follows the
   * sun, and the moon is drawn as what is seen, not what is counted.
   */
  moon: { x: number; y: number; altitude: number } | null;
};

/**
 * A night along the floor: where the track left the chart (x1, at1) and
 * where it comes back (x2, at2). A moment between them is placed by its
 * share of the time (`acrossNight`).
 */
export type TrackNight = { x1: number; at1: number; x2: number; at2: number };

export function acrossNight(n: TrackNight, at: number): number {
  const f = n.at2 > n.at1 ? Math.max(0, Math.min(1, (at - n.at1) / (n.at2 - n.at1))) : 0;
  return n.x1 + (n.x2 - n.x1) * f;
}

export type TrackInput = {
  kind: TrackKind;
  now: Date;
  latitude: number;
  longitude: number;
  /** The window the track is drawn over: the local day for the sun, sunset to sunrise for the moon. */
  from: Date;
  to: Date;
  /** The next prayer's time (the ring), or null. */
  nextAt: Date | null;
  /** The prayer the interval runs from — Isha through the night — marked where the body was then (`start`). */
  prevAt?: Date | null;
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function positionOf(kind: TrackKind, at: Date, latitude: number, longitude: number): SkyPosition {
  return kind === 'sun' ? sunPosition(at, latitude, longitude) : moonPosition(at, latitude, longitude);
}

/**
 * Azimuth as the chart reads it: from south-facing (north of the
 * equator) or north-facing (south of it), so the path through the
 * meridian is continuous.
 */
export function chartAzimuth(azimuth: number, latitude: number): number {
  return latitude >= 0 ? azimuth : (azimuth + 180) % 360;
}

/**
 * Where the track enters and leaves the chart, in chart azimuth —
 * the day's span. Null when it never crosses the floor (circumpolar,
 * or wholly under).
 */
export function trackSpan(
  samples: Array<{ altitude: number; azimuth: number }>,
): { from: number; to: number } | null {
  let rise: number | null = null;
  let set: number | null = null;
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1];
    const cur = samples[i];
    if (cur === undefined || prev === undefined) continue;
    if (prev.altitude < TRACK_FLOOR && cur.altitude >= TRACK_FLOOR) rise = cur.azimuth;
    if (prev.altitude >= TRACK_FLOOR && cur.altitude < TRACK_FLOOR) set = prev.azimuth;
  }
  if (rise == null || set == null) return null;
  return { from: rise, to: set };
}

/**
 * THE DAY'S TRACK IS SAMPLED ONCE.
 *
 * A track is 289 positions of the sun (a day at five minutes) or a night's
 * worth of the moon's, each a page of trigonometry — 1.6 ms on a laptop's
 * JIT, ten times that under Hermes on a phone — and it was sampled afresh
 * every minute, and once per keyframe of a launch run, up to nine times in
 * the run's first render. The track is the window's and the place's, not
 * the minute's: it is sampled once per (body, window, place) and kept;
 * the minute only places the body, the ring and the stretch on it.
 * A handful of windows are kept — today's sun and tonight's moon, and a
 * run's across midnight — and the oldest goes first.
 */
type Sampled = {
  raw: Array<{ at: number; altitude: number; azimuth: number }>;
  peak: number;
  top: number;
  byHour: boolean;
  circumpolar: boolean;
  across: (p: { at: number; azimuth: number }) => number;
  base: TrackBase[];
  /** An azimuth as this chart reads it (facing where the body transits). */
  face: (azimuth: number) => number;
  /** The span sampled: the window, or the moon's pass. */
  from: number;
  to: number;
};
const SAMPLED_KEEP = 4;
/** How far, in samples, the moon's pass is followed past the night's window: half a day. */
const MOON_PASS_REACH = (12 * 60) / TRACK_STEP_MINUTES;
const sampledCache = new Map<string, Sampled>();
/** Coordinates to ~100 m: a reader's GPS jitter is not a new track. */
const placeKey = (v: number) => v.toFixed(3);

function sampleTrack(kind: TrackKind, t0: number, t1: number, latitude: number, longitude: number): Sampled {
  const key = `${kind}|${t0}|${t1}|${placeKey(latitude)}|${placeKey(longitude)}`;
  const kept = sampledCache.get(key);
  if (kept) {
    // Most recent last, so the oldest is the first the map iterates.
    sampledCache.delete(key);
    sampledCache.set(key, kept);
    return kept;
  }
  const step = TRACK_STEP_MINUTES * 60_000;
  // THE MOON'S WHOLE PASS. The night's window (Maghrib to sunrise) cuts a
  // moon that rises in the night and is still up at dawn — a waning one —
  // or one already up at Maghrib: the window held a rising with no
  // setting, the span came out null, and the chart fell back to the whole
  // circle, so the moon's path was drawn in a quarter of the width. The
  // window only says when the band follows the moon; its path is the pass
  // the night is about — of the passes the window touches, the one with
  // most of it above the horizon in the window (not the tail of
  // yesterday's, still near the line at Maghrib) — followed either side
  // until the moon is off the chart, or half a day has gone.
  let from = t0;
  let to = t1;
  if (kind === 'moon') {
    const on = (at: number) => positionOf(kind, new Date(at), latitude, longitude).altitude >= TRACK_FLOOR;
    let best: { a: number; b: number; up: number } | null = null;
    let run: { a: number; b: number; up: number } | null = null;
    for (let at = t0; at <= t1 + 1; at += step) {
      const alt = positionOf(kind, new Date(at), latitude, longitude).altitude;
      if (alt >= TRACK_FLOOR) {
        const up = alt >= 0 ? 1 : 0;
        run = run != null ? { a: run.a, b: at, up: run.up + up } : { a: at, b: at, up };
        if (!best || run.up >= best.up) best = run;
      } else {
        run = null;
      }
    }
    if (best) {
      from = best.a;
      to = best.b;
      for (let n = 0; n < MOON_PASS_REACH && on(from - step); n++) from -= step;
      for (let n = 0; n < MOON_PASS_REACH && on(to + step); n++) to += step;
      // One sample off the chart either side, so the pass meets the floor.
      from -= step;
      to += step;
    }
  }
  const raw: Array<{ at: number; altitude: number; azimuth: number }> = [];
  for (let at = from; at <= to + 1; at += step) {
    const p = positionOf(kind, new Date(at), latitude, longitude);
    raw.push({ at, altitude: p.altitude, azimuth: p.azimuth });
  }
  // WHICH WAY THE READER FACES: toward where the body crosses the meridian
  // today, not toward the equator. In the tropics the sun passes north of
  // the zenith half the year and south of it the other half (Singapore in
  // June, Nairobi and Quito in December), and a chart facing the equator
  // put its transit on the seam behind the reader — the sun ran off one
  // edge at noon and came back on the other. Away from the tropics this is
  // the hemisphere's own answer (chartAzimuth).
  const crest = highest(raw);
  const crestAz = raw[crest]?.azimuth ?? 180;
  const facingNorth = raw.length ? crestAz < 90 || crestAz > 270 : latitude < 0;
  const face = (az: number) => (facingNorth ? (az + 180) % 360 : az);
  for (const p of raw) p.azimuth = face(p.azimuth);
  const peak = raw.reduce((m, p) => Math.max(m, p.altitude), -90);
  const top = Math.max(TRACK_MIN_TOP, peak);
  const byHour = peak > TRACK_ZENITH_ABOVE;
  const span = trackSpan(raw);
  const circumpolar = span == null && raw.every(p => p.altitude >= TRACK_FLOOR);
  let across: (p: { at: number; azimuth: number }) => number;
  if (byHour) {
    // By the hour from the peak: transit in the middle, the pass's rising
    // and setting through the floor at the edges. By the hour of the DAY,
    // not the window's clock — a window that is not a calendar day (the
    // 24 hours to the next prayer, under Minimal) holds the end of one
    // pass and the start of the next, and they must land where the day's
    // one pass would, as an azimuth does.
    const k = highest(raw);
    const up = (i: number) => (raw[i]?.altitude ?? -90) >= TRACK_FLOOR;
    const timeAt = (i: number) => sure(raw[i], 'a sample of the pass').at;
    let i0 = k;
    while (i0 > 0 && up(i0 - 1)) i0--;
    let i1 = k;
    while (i1 < raw.length - 1 && up(i1 + 1)) i1++;
    const noon = timeAt(k);
    const half = Math.max(noon - timeAt(i0), timeAt(i1) - noon, step);
    const DAY = 24 * 3_600_000;
    const ofDay = (at: number) => ((((at - noon) % DAY) + DAY + DAY / 2) % DAY) - DAY / 2;
    across = p => clamp01(0.5 + ofDay(p.at) / (2 * half));
  } else {
    let a: number;
    let b: number;
    if (span) {
      a = span.from - SPAN_MARGIN;
      b = span.to + SPAN_MARGIN;
    } else {
      // Circumpolar, or wholly under: the whole circle. The chart azimuth
      // has noon at 180 and midnight at 0/360, so noon lands in the
      // middle and midnight at the edges, where the seam is.
      a = 0;
      b = 360;
    }
    // A span that runs backwards (a setting azimuth smaller than the
    // rising one, which the chart azimuth avoids but a strange day may
    // not) is read as the circle too.
    if (b <= a) {
      a = 0;
      b = 360;
    }
    across = p => clamp01((p.azimuth - a) / (b - a));
  }
  const base: TrackBase[] = raw
    .filter(p => p.altitude >= TRACK_FLOOR)
    .map(p => ({
      x: across(p),
      y: p.altitude >= 0 ? 1 - clamp01(p.altitude / top) : 1,
      altitude: p.altitude,
      under: p.altitude < 0,
      at: p.at,
    }));
  const sampled: Sampled = { raw, peak, top, byHour, circumpolar, across, base, face, from, to };
  sampledCache.set(key, sampled);
  while (sampledCache.size > SAMPLED_KEEP) {
    const oldest = sampledCache.keys().next().value;
    if (oldest === undefined) break;
    sampledCache.delete(oldest);
  }
  return sampled;
}

/** Forget the kept tracks (tests). */
export function clearTrackCache(): void {
  sampledCache.clear();
}

/**
 * Today's track, sampled through `from`–`to`, and where the body and the
 * next prayer sit on it. Everything in the band's unit square.
 */
export function trackFrame(input: TrackInput): TrackFrame {
  const { kind, now, latitude, longitude, from, to, nextAt } = input;
  const t0 = from.getTime();
  const t1 = Math.max(t0, to.getTime());
  const { peak, top, byHour, circumpolar, across, base, face, from: passFrom, to: passTo } = sampleTrack(
    kind,
    t0,
    t1,
    latitude,
    longitude,
  );
  // On the pass drawn, or not at all: a moon on another pass (yesterday's,
  // setting at Maghrib) has no place on this one.
  const onPass = (at: number) => at >= passFrom && at <= passTo;
  const nextMs = nextAt ? nextAt.getTime() : null;
  const nowMs = now.getTime();
  const point = (p: { at: number; altitude: number; azimuth: number }): TrackPoint => ({
    x: across(p),
    y: p.altitude >= 0 ? 1 - clamp01(p.altitude / top) : 1,
    altitude: p.altitude,
    under: p.altitude < 0,
    remaining: nextMs != null && p.at >= nowMs && p.at <= nextMs,
    at: p.at,
  });
  const points = base.map(p => ({ ...p, remaining: nextMs != null && p.at >= nowMs && p.at <= nextMs }));
  const here = positionOf(kind, now, latitude, longitude);
  const hereAz = face(here.azimuth);
  const body =
    here.altitude >= TRACK_FLOOR && onPass(nowMs)
      ? { ...point({ at: nowMs, altitude: here.altitude, azimuth: hereAz }), azimuth: here.azimuth }
      : null;
  // PAST THE FLOOR, BY THE CLOCK. Where the body is deeper than the chart
  // goes (the night's deep, under the north) it is placed along the floor
  // between where it left the chart and where it comes back, at its share
  // of the time between the two — so from Isha on the right to Fajr on
  // the left it moves as the hours do, not by its azimuth, which would
  // pin it to an edge and then jump. A window that holds only one side of
  // the night (the polar night's one short pass) takes the other from the
  // day before or after: the pass comes round once a day.
  const DAY = 24 * 3_600_000;
  const nightAt = (t: number): TrackNight | null => {
    if (!base.length) return null;
    let before: { x: number; at: number } | null = null;
    let after: { x: number; at: number } | null = null;
    for (const p of base) {
      if (p.at <= t) before = p;
      else {
        after = p;
        break;
      }
    }
    const [first] = base, last = base[base.length - 1];
    if (!first || !last) return null;
    if (!before) before = { x: last.x, at: last.at - DAY };
    if (!after) after = { x: first.x, at: first.at + DAY };
    if (!(after.at > before.at) || t < before.at || t > after.at) return null;
    return { x1: before.x, at1: before.at, x2: after.x, at2: after.at };
  };
  const floorX = (t: number): number | null => {
    const n = nightAt(t);
    return n ? acrossNight(n, t) : null;
  };
  // A moment's place: on the track where it is on the chart, on the floor
  // by the clock where it is deeper.
  const placeAt = (at: number): TrackPoint | null => {
    if (!onPass(at)) return null;
    const pos = positionOf(kind, new Date(at), latitude, longitude);
    if (pos.altitude >= TRACK_FLOOR) return point({ at, altitude: pos.altitude, azimuth: face(pos.azimuth) });
    const x = floorX(at);
    if (x == null) return null;
    return { x, y: 1, altitude: pos.altitude, under: true, remaining: nextMs != null && at >= nowMs && at <= nextMs, at };
  };
  const ring = nextAt ? placeAt(nextAt.getTime()) : null;
  const start = input.prevAt ? placeAt(input.prevAt.getTime()) : null;
  const night = body == null && onPass(nowMs) ? nightAt(nowMs) : null;
  const deep = body == null && onPass(nowMs) ? (night ? acrossNight(night, nowMs) : across({ at: nowMs, azimuth: hereAz })) : null;
  let moon: TrackFrame['moon'] = null;
  if (kind === 'sun') {
    const m = moonPosition(now, latitude, longitude);
    if (m.altitude > 0) {
      const az = face(m.azimuth);
      // By the hour the chart's across is the sun's clock, which says
      // nothing of the moon: east to west by its azimuth instead.
      const x = byHour ? clamp01((az - 90) / 180) : across({ at: nowMs, azimuth: az });
      moon = { x, y: 1 - clamp01(m.altitude / top), altitude: m.altitude };
    }
  }
  return { kind, base, points, body, ring, peak, top, circumpolar, byHour, deep, night, start, nowAt: nowMs, nextAt: nextMs, moon };
}

/**
 * The window the band is drawn over by day: the sun over the local day.
 *
 * IT USED TO FOLLOW THE MOON BY NIGHT, from Maghrib to sunrise. On a
 * night near the new moon there is no moon in the night at all — in
 * Stockholm on 7 November 2026 it rose at 06:50, half an hour before the
 * sun — and the chart drew its daytime path over an empty band, with no
 * mark for now from Isha until four, and the ring at Fajr wherever the
 * MOON would be then, which moves from night to night with the phase. The
 * night's prayers are the sun's depth, so the night follows the sun (the
 * caller's window to the next prayer, as Minimal's does) and the moon is
 * drawn where it is while it is up (`TrackFrame.moon`).
 */
export function trackWindow(now: Date): { kind: TrackKind; from: Date; to: Date } {
  const from = new Date(now);
  from.setHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setDate(to.getDate() + 1);
  return { kind: 'sun', from, to };
}

/** Where in the samples the body stands highest (the first of equals). */
function highest(samples: ReadonlyArray<{ altitude: number }>): number {
  let k = 0;
  let top = -Infinity;
  samples.forEach((p, i) => {
    if (p.altitude > top) [k, top] = [i, p.altitude];
  });
  return k;
}

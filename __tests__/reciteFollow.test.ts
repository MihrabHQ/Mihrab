/**
 * The follower against its reference (docs/quran-recite-build.md §3.3).
 *
 * Each fixture is a studio recitation run through tools/recite-t0's
 * `stream_sim.follow` (export_vectors.py): every hop's window of
 * log-probabilities, the hop's time and its two speech answers, and what the
 * Python follower concluded. The port must hear the same words at the same
 * hops, pass the same words, stop and relocate as often and where it did.
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { VOCAB } from '../src/quran/recite/letters';
import {
  createFollower, cursorOf, heardOf, saidIt, step, type FollowEvent,
} from '../src/quran/recite/follow';

type Fixture = {
  name: string;
  words: string[];
  startAnywhere: boolean;
  hops: { t: number; T: number; lp: string; speech: [boolean, boolean] }[];
  heardAt: (number | null)[];
  skipped: number[];
  stops: number;
  relocLog: [number, number, number][];
};

const DIR = path.join(__dirname, 'fixtures/recite/hops');
const NAMES = fs.readdirSync(DIR).filter(f => f.endsWith('.json.gz')).sort();

function load(file: string): Fixture {
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DIR, file))).toString('utf8'));
}

/** One byte per value: q = −16·lp. */
function decode(b64: string, T: number): Float32Array {
  const bytes = Buffer.from(b64, 'base64');
  expect(bytes.length).toBe(T * VOCAB);
  const out = new Float32Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = -bytes[i] / 16;
  return out;
}

function replay(fx: Fixture) {
  const s = createFollower(fx.words, { startAnywhere: fx.startAnywhere });
  const events: FollowEvent[] = [];
  for (const h of fx.hops) {
    events.push(...step(s, { logp: decode(h.lp, h.T), T: h.T, end: h.t }, { relocate: h.speech[0], stuck: h.speech[1] }));
  }
  return { s, events };
}

describe.each(NAMES)('%s', file => {
  const fx = load(file);
  const { s, events } = replay(fx);

  test('the same words heard, at the same hops', () => {
    const got = heardOf(s);
    expect(got.map(h => (h === null ? null : Math.round(h * 1000) / 1000)))
      .toEqual(fx.heardAt.map(h => (h === null ? null : Math.round(h * 1000) / 1000)));
  });

  test('the same words passed', () => {
    const heard = heardOf(s);
    const skipped = heard.map((h, k) => (h === null && k < cursorOf(s) ? k : -1)).filter(k => k >= 0);
    expect(skipped).toEqual(fx.skipped);
  });

  test('the same stops and relocations', () => {
    expect(events.filter(e => e.kind === 'stuck').length).toBe(fx.stops);
    const found = events.filter((e): e is Extract<FollowEvent, { kind: 'found' }> => e.kind === 'found');
    expect(found.map(e => [Math.round(e.at * 10) / 10, e.from, e.to])).toEqual(fx.relocLog);
  });

  test('every heard event is a heard word, once', () => {
    const heardEvents = events.filter(e => e.kind === 'heard').map(e => (e as { index: number }).index);
    expect(new Set(heardEvents).size).toBe(heardEvents.length);
    expect(heardEvents.sort((a, b) => a - b)).toEqual(
      heardOf(s).map((h, k) => (h === null ? -1 : k)).filter(k => k >= 0),
    );
  });
});

describe('the cases mean what they say', () => {
  test('67:3 left out: exactly its words passed', () => {
    const fx = load('mulk-skip.json.gz');
    const { events } = replay(fx);
    const passed = events.filter(e => e.kind === 'passed').map(e => (e as { index: number }).index);
    expect(passed.length).toBe(18);
  });

  test('a page begun at 67:3: nothing before it passed', () => {
    const fx = load('mulk-anywhere.json.gz');
    const { events } = replay(fx);
    expect(events.some(e => e.kind === 'passed')).toBe(false);
    const first = events.find(e => e.kind === 'found');
    expect(first).toMatchObject({ kind: 'found', to: 20 });
  });
});

describe('I said it', () => {
  test('takes the word and moves past it', () => {
    const s = createFollower(['قل', 'هو', 'الله', 'احد']);
    const ev = saidIt(s, 1, 3.0);
    expect(ev).toEqual([
      { kind: 'heard', index: 1, at: 3 },
      { kind: 'passed', index: 0, at: 3 },
    ]);
    expect(cursorOf(s)).toBe(2);
  });
});

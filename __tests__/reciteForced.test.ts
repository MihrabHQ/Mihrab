/**
 * The scoring of a window, which the phones do natively (ReciteForced.kt,
 * ReciteForced.swift) and the browser here (forced.ts): one set of cases.
 *
 * fixtures/recite/forced.json.gz is what forced.ts answers at every hop of
 * the recorded recitations (fixtures/recite/hops), for the words the follower
 * looks for there. This file holds forced.ts to it;
 * scripts/contract-test-native.sh holds the Kotlin and the Swift.
 * After a change to forced.ts that is meant:
 *   WRITE_FORCED=1 npx jest __tests__/reciteForced
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { createFollower, cursorOf, heardOf, lookOf, step, type FollowEvent, type Matched } from '../src/quran/recite/follow';
import { force, greedyLetters } from '../src/quran/recite/forced';

const DIR = path.join(__dirname, 'fixtures/recite');
const FILE = path.join(DIR, 'forced.json.gz');
type Case = Matched & { file: string; hop: number };
type Fixture = { words: string[]; startAnywhere: boolean; hops: { t: number; T: number; lp: string; speech: [boolean, boolean] }[] };
const NAMES = fs.readdirSync(path.join(DIR, 'hops')).filter(f => f.endsWith('.json.gz')).sort();
const load = (f: string): Fixture => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DIR, 'hops', f))).toString('utf8'));
const decode = (b64: string) => Float32Array.from(Buffer.from(b64, 'base64'), q => -q / 16);
const flat = (m: Map<number, number>) => [...m].flat();

/** Every hop, followed on this side alone; `see` is given what the hop was asked and answered. */
function follow(fx: Fixture, matchedAt: (hop: number) => Matched | null, see?: (hop: number, m: Matched) => void) {
  const s = createFollower(fx.words, { startAnywhere: fx.startAnywhere });
  const events: FollowEvent[] = [];
  fx.hops.forEach((h, i) => {
    const logp = decode(h.lp);
    const look = lookOf(s);
    if (see) {
      const r = force(logp, h.T, look.words.split(' '), look.startMax);
      see(i, { ...look, present: flat(r.present), last: flat(r.last), elsewhere: r.elsewhere, letters: greedyLetters(logp, h.T).join('') });
    }
    const matched = matchedAt(i);
    events.push(...step(s, {
      logp: matched ? () => { throw new Error('the probabilities were read'); } : logp,
      T: h.T, end: h.t, matched,
    }, { relocate: h.speech[0], stuck: h.speech[1] }));
  });
  return { heard: heardOf(s), cursor: cursorOf(s), events };
}

if (process.env.WRITE_FORCED) {
  const cases: Case[] = [];
  for (const file of NAMES) follow(load(file), () => null, (hop, m) => cases.push({ file, hop, ...m }));
  fs.writeFileSync(FILE, zlib.gzipSync(JSON.stringify(cases), { level: 9 }));
}

const CASES: Case[] = JSON.parse(zlib.gunzipSync(fs.readFileSync(FILE)).toString('utf8'));

describe.each(NAMES)('%s', file => {
  const fx = load(file);
  const mine = CASES.filter(c => c.file === file);

  test('forced.ts gives the answers the phones are held to', () => {
    const got: Case[] = [];
    follow(fx, () => null, (hop, m) => got.push({ file, hop, ...m }));
    expect(got).toEqual(mine);
  });

  test('followed by the phone\'s answers, nothing is different and no probability is read', () => {
    const { file: _f, hop: _h, ...first } = mine[0];
    expect(first.words.length).toBeGreaterThan(0);
    expect(follow(fx, i => mine[i])).toEqual(follow(fx, () => null));
  });

  test('an answer for other words is not taken', () => {
    const s = createFollower(fx.words, { startAnywhere: fx.startAnywhere });
    const h = fx.hops[0];
    const read = jest.fn(() => decode(h.lp));
    step(s, { logp: read, T: h.T, end: h.t, matched: { ...mine[0], words: 'غير هذا' } }, { relocate: false, stuck: false });
    expect(read).toHaveBeenCalled();
  });
});

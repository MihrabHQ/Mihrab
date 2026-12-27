/**
 * The recitation session (docs/quran-recite-build.md §3.7), driven with a
 * fake engine and clock, and with the windows of the follower's fixtures.
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { expectedWordsOfAyah, type ExpectedWord } from '../src/quran/recite/expected';
import { VOCAB } from '../src/quran/recite/letters';
import {
  createSession, type Permission, type ReciteEngine, type ReciteWindow, type ReciteWhere,
  reciteWhereOf,
} from '../src/quran/recite/session';

type Fx = { words: string[]; hops: { T: number; lp: string; speech: [boolean, boolean] }[] };
const load = (f: string): Fx =>
  JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures/recite/hops', f))).toString('utf8'));

function windowsOf(fx: Fx): ReciteWindow[] {
  return fx.hops.map(h => {
    const bytes = Buffer.from(h.lp, 'base64');
    const logp = new Float32Array(h.T * VOCAB);
    for (let i = 0; i < bytes.length; i++) logp[i] = -bytes[i] / 16;
    const loud = h.speech[0] ? 1 : 0.01;
    return { logp, T: h.T, speech: [loud, loud, loud, loud] };
  });
}

/** The fixture's words with their places, from the bundled text. */
function placed(fx: Fx, surah: number, ayahs: number[]): ExpectedWord[] {
  const file = path.join(__dirname, '..', 'assets/quran/surahs', `${String(surah).padStart(3, '0')}.json`);
  const text = (JSON.parse(fs.readFileSync(file, 'utf8')) as { arabic: string[] }).arabic;
  const out = ayahs.flatMap(a => expectedWordsOfAyah(surah, a, text[a - 1]));
  expect(out.map(w => w.letters)).toEqual(fx.words);
  return out;
}

function fakeClock() {
  let now = 1_000_000;
  let timers: { at: number; fn: () => void; id: number }[] = [];
  let id = 0;
  return {
    now: () => now,
    setTimeout(fn: () => void, ms: number) {
      timers.push({ at: now + ms, fn, id: ++id });
      return id;
    },
    clearTimeout(h: unknown) {
      timers = timers.filter(t => t.id !== h);
    },
    advance(ms: number) {
      const until = now + ms;
      for (;;) {
        const due = timers.filter(t => t.at <= until).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        timers = timers.filter(t => t !== due);
        now = due.at;
        due.fn();
      }
      now = until;
    },
  };
}

function fakeEngine(opts: { model?: boolean; perm?: Permission; ask?: Permission; loadFails?: boolean; startFails?: string } = {}) {
  let win: ((w: ReciteWindow) => void) | null = null;
  let interrupted: (() => void) | null = null;
  let loaded = false;
  const calls: string[] = [];
  const engine: ReciteEngine = {
    modelPresent: () => opts.model ?? true,
    permission: async () => opts.perm ?? 'granted',
    requestPermission: async () => { calls.push('ask'); return opts.ask ?? 'granted'; },
    isLoaded: () => loaded,
    load: async () => { calls.push('load'); if (opts.loadFails) throw new Error('load-failed:x'); loaded = true; },
    unload: () => { calls.push('unload'); loaded = false; },
    start: async () => { calls.push('start'); if (opts.startFails) throw new Error(opts.startFails); },
    stop: () => { calls.push('stop'); },
    onWindow: cb => { win = cb; return () => { win = null; }; },
    onLevel: () => () => {},
    onInterrupted: cb => { interrupted = cb; return () => { interrupted = null; }; },
  };
  return {
    engine, calls,
    send: (w: ReciteWindow) => win?.(w),
    interrupt: () => interrupted?.(),
    listening: () => win !== null,
  };
}

const REVIEW: ReciteWhere = { kind: 'review', portionIds: ['p'], from: 1, to: 4, practice: false };

function setup(words: ExpectedWord[], engineOpts = {}, anywhere = false) {
  const clock = fakeClock();
  const eng = fakeEngine(engineOpts);
  const marks: [string, string][] = [];
  const done: ReciteWhere[] = [];
  const s = createSession({
    engine: eng.engine,
    clock,
    wordsFor: async () => words,
    startAnywhere: () => anywhere,
    onAyahMark: (k, m) => marks.push([k, m]),
    onSpanDone: w => done.push(w),
  });
  const play = (ws: ReciteWindow[]) => ws.forEach(w => { clock.advance(400); eng.send(w); });
  return { clock, eng, marks, done, s, play };
}

const IKHLAS = load('ikhlas.json.gz');
const IKHLAS_WORDS = placed(IKHLAS, 112, [1, 2, 3, 4]);

describe('starting', () => {
  test('no model: the first sheet, nothing opened', async () => {
    const { s, eng } = setup(IKHLAS_WORDS, { model: false });
    await s.startRecite(REVIEW);
    expect(s.getSnapshot()).toMatchObject({ phase: 'idle', reason: 'no-model' });
    expect(eng.calls).toEqual([]);
  });

  test('permission asked once; denied and blocked are told apart', async () => {
    let t = setup(IKHLAS_WORDS, { perm: 'undetermined', ask: 'denied' });
    await t.s.startRecite(REVIEW);
    expect(t.s.getSnapshot().reason).toBe('no-permission');
    expect(t.eng.calls).toEqual(['ask']);
    t = setup(IKHLAS_WORDS, { perm: 'blocked' });
    await t.s.startRecite(REVIEW);
    expect(t.s.getSnapshot().reason).toBe('blocked');
  });

  test('a model that will not load, a microphone in use', async () => {
    let t = setup(IKHLAS_WORDS, { loadFails: true });
    await t.s.startRecite(REVIEW);
    expect(t.s.getSnapshot().reason).toBe('load-failed');
    t = setup(IKHLAS_WORDS, { startFails: 'busy' });
    await t.s.startRecite(REVIEW);
    expect(t.s.getSnapshot()).toMatchObject({ phase: 'idle', reason: 'busy' });
    expect(t.eng.listening()).toBe(false);
  });

  test('why it could not begin stays with the place it was asked for, until it is put away', async () => {
    const { s } = setup(IKHLAS_WORDS, { startFails: 'no-input' });
    await s.startRecite(REVIEW);
    expect(s.getSnapshot()).toMatchObject({ phase: 'idle', where: null, reason: 'no-input', tried: REVIEW });
    expect(reciteWhereOf(s.getSnapshot())).toEqual(REVIEW);
    s.stopRecite('stop');
    expect(s.getSnapshot()).toMatchObject({ phase: 'idle', reason: null, tried: null });
  });
});

describe('a clean recitation', () => {
  test('every āyah knew, the span done, then idle, then unloaded', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    expect(t.s.getSnapshot().phase).toBe('listening');
    t.play(windowsOf(IKHLAS));
    const snap = t.s.getSnapshot();
    expect(snap.phase).toBe('ended');
    expect(snap.endedWhy).toBe('end');
    expect([...snap.ayahs.values()]).toEqual(['knew', 'knew', 'knew', 'knew']);
    expect(t.marks.map(m => m[1])).toEqual(['knew', 'knew', 'knew', 'knew']);
    expect(t.done).toEqual([REVIEW]);
    expect(snap.resumable).toBeNull();
    t.clock.advance(4_000);
    expect(t.s.getSnapshot().phase).toBe('idle');
    expect(t.eng.calls).not.toContain('unload');
    t.clock.advance(60_000);
    expect(t.eng.calls).toContain('unload');
  });
});

describe('a skipped āyah', () => {
  test('67:3 marked missed, the others knew', async () => {
    const fx = load('mulk-skip.json.gz');
    const words = placed(fx, 67, [1, 2, 3, 4, 5]);
    const t = setup(words);
    await t.s.startRecite({ kind: 'review', portionIds: ['m'], from: 1, to: 5, practice: false });
    t.play(windowsOf(fx));
    const a = t.s.getSnapshot().ayahs;
    expect(a.get('67:3')).toBe('missed');
    expect(['67:1', '67:2', '67:4', '67:5'].map(k => a.get(k))).toEqual(['knew', 'knew', 'knew', 'knew']);
  });
});

describe('start anywhere', () => {
  test('finding, then listening at 67:3; 67:1–2 unchecked', async () => {
    const fx = load('mulk-anywhere.json.gz');
    const words = placed(fx, 67, [1, 2, 3, 4, 5]);
    const t = setup(words, {}, true);
    await t.s.startRecite({ kind: 'mushaf', pages: [562] });
    expect(t.s.getSnapshot().phase).toBe('finding');
    t.play(windowsOf(fx));
    const a = t.s.getSnapshot().ayahs;
    expect(a.get('67:1')).toBe('unchecked');
    expect(a.get('67:3')).toBe('knew');
  });

  test('a slower phone, one window per pause, still finds the place', async () => {
    // Per-pause phones (§3.6) score once at each pause, seconds apart: the
    // windows cover successive stretches, never the same words twice. The
    // two-hop agreement that finds the place in live mode must accept a
    // window that continues the last one.
    const fx = load('mulk-anywhere.json.gz');
    const words = placed(fx, 67, [1, 2, 3, 4, 5]);
    const t = setup(words, {}, true);
    await t.s.startRecite({ kind: 'mushaf', pages: [562] });
    const every = 15;
    windowsOf(fx).filter((_, i) => i % every === every - 1).forEach(w => {
      t.clock.advance(400 * every);
      t.eng.send(w);
    });
    const snap = t.s.getSnapshot();
    expect(snap.phase).not.toBe('finding');
    // Begun at 67:3: what came before was not recited, so not missed, and no
    // "stuck" while the place was still being looked for.
    expect(snap.ayahs.get('67:1')).toBe('unchecked');
    expect(snap.ayahs.get('67:2')).toBe('unchecked');
    expect(snap.cursor?.ayah ?? 0).toBeGreaterThanOrEqual(5);
  });
});

describe('pausing, ending unasked, continuing', () => {
  test('the sheet pauses the microphone and windows are ignored', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.s.pauseRecite();
    expect(t.s.getSnapshot().phase).toBe('paused');
    expect(t.eng.calls).toContain('stop');
    t.play(windowsOf(IKHLAS).slice(0, 20));
    expect(t.s.getSnapshot().cursor).toMatchObject({ ayah: 1, position: 1 });
    await t.s.resumeRecite();
    expect(t.s.getSnapshot().phase).toBe('listening');
  });

  test('a call: ended, resumable for an hour, from where it was', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.play(windowsOf(IKHLAS).slice(0, 20));
    const at = t.s.getSnapshot().cursor;
    t.eng.interrupt();
    expect(t.s.getSnapshot()).toMatchObject({ phase: 'ended', endedWhy: 'interrupted' });
    expect(t.s.resumable()?.cursor).toEqual(at);
    t.clock.advance(3_600_000 + 1);
    expect(t.s.resumable()).toBeNull();
  });

  test('going to the background unloads at once', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.s.stopRecite('background');
    expect(t.eng.calls.slice(-2)).toEqual(['stop', 'unload']);
  });
});

describe('silence and absence', () => {
  const quiet: ReciteWindow = {
    logp: new Float32Array(10 * VOCAB).map((_, i) => (i % VOCAB === 0 ? 0 : -20)),
    T: 10,
    speech: [0.001, 0.001, 0.001, 0.001],
  };

  test('silence before the reciter has begun is not stuck, and marks nothing', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.play(Array(40).fill(quiet));
    expect(t.s.getSnapshot().stuck).toBe(false);
    expect([...t.s.getSnapshot().ayahs.values()].every(m => m === 'unchecked')).toBe(true);
  });

  test('six seconds of silence after beginning, with the text hidden, is stuck', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.play(windowsOf(IKHLAS).slice(0, 12));
    t.play(Array(14).fill(quiet));
    expect(t.s.getSnapshot().stuck).toBe(false);
    t.play(Array(4).fill(quiet));
    expect(t.s.getSnapshot().stuck).toBe(true);
  });

  test('with the text shown, silence is only silence', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite({ kind: 'ayahs', surah: 112, from: 1, hidden: false });
    t.play(windowsOf(IKHLAS).slice(0, 12));
    t.play(Array(20).fill(quiet));
    expect(t.s.getSnapshot().stuck).toBe(false);
  });

  test('two minutes of silence ends the session', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.play(Array(300).fill(quiet));
    expect(t.s.getSnapshot().phase).toBe('listening');
    t.play(Array(3).fill(quiet));
    expect(t.s.getSnapshot()).toMatchObject({ phase: 'ended', endedWhy: 'silence' });
  });

  test('half an hour untouched asks; a tap answers; no answer ends it', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.clock.advance(1_800_000);
    expect(t.s.getSnapshot().stillReciting).toBe(true);
    t.s.touch();
    expect(t.s.getSnapshot().stillReciting).toBe(false);
    t.clock.advance(1_800_000 + 60_000);
    expect(t.s.getSnapshot()).toMatchObject({ phase: 'ended', endedWhy: 'silence' });
  });
});

describe('the hand', () => {
  test('I said it: heard, past it, not stuck', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.s.saidIt(0);
    const snap = t.s.getSnapshot();
    expect(snap.words[0].state).toBe('heard');
    expect(snap.cursor).toMatchObject({ ayah: 1, position: 2 });
    expect(snap.stuck).toBe(false);
  });

  test('a peek misses its āyah', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.s.peek(5);
    t.play(windowsOf(IKHLAS));
    expect(t.s.getSnapshot().ayahs.get('112:2')).toBe('missed');
    expect(t.s.getSnapshot().ayahs.get('112:1')).toBe('knew');
  });

  test('holding an āyah misses it, and only it', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.s.peekAyah(112, 3);
    t.play(windowsOf(IKHLAS));
    const a = t.s.getSnapshot().ayahs;
    expect(a.get('112:3')).toBe('missed');
    expect(['112:1', '112:2', '112:4'].map(k => a.get(k))).toEqual(['knew', 'knew', 'knew']);
  });

  test('the place moved under the session: it carries on from its word', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.play(windowsOf(IKHLAS).slice(0, 20));
    const at = t.s.getSnapshot().cursor;
    await t.s.moveSpan({ kind: 'mushaf', pages: [604] });
    expect(t.s.getSnapshot().cursor).toEqual(at);
    expect(t.s.getSnapshot().phase).toBe('listening');
  });

  test('Hide (or a page turned) before the place is found does not fix it to the top of the page', async () => {
    const t = setup(IKHLAS_WORDS, {}, true);
    await t.s.startRecite({ kind: 'mushaf', pages: [604] });
    expect(t.s.getSnapshot().phase).toBe('finding');
    await t.s.moveSpan({ kind: 'mushaf', pages: [604], hidden: true });
    expect(t.s.getSnapshot().phase).toBe('finding');
    expect(t.s.getSnapshot().where).toMatchObject({ hidden: true });
  });
});

describe('the hand sets the place ("I am here")', () => {
  const MUSHAF: ReciteWhere = { kind: 'mushaf', pages: [604] };
  const at = (t: ReturnType<typeof setup>) => t.s.getSnapshot().cursor;

  test('before the voice is found: listening from the āyah tapped, nothing before it marked', async () => {
    const t = setup(IKHLAS_WORDS, {}, true);
    await t.s.startRecite(MUSHAF);
    expect(t.s.placeAt(112, 3)).toBe(true);
    expect(t.s.getSnapshot().phase).toBe('listening');
    expect(at(t)).toMatchObject({ surah: 112, ayah: 3, position: 1 });
    const a = t.s.getSnapshot().ayahs;
    expect([a.get('112:1'), a.get('112:2')]).toEqual(['unchecked', 'unchecked']);
  });

  test('forward: the words stepped over are not a miss', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.s.placeAt(112, 4);
    expect(at(t)).toMatchObject({ ayah: 4, position: 1 });
    const s = t.s.getSnapshot();
    expect(['112:1', '112:2', '112:3'].map(k => s.ayahs.get(k))).toEqual(['unchecked', 'unchecked', 'unchecked']);
    expect(s.words.filter(w => w.state === 'muted')).toHaveLength(0);
  });

  test('back: a retake — what was heard from there on is to be heard again', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    const all = windowsOf(IKHLAS);
    t.play(all.slice(0, Math.floor(all.length * 0.7)));
    expect(t.s.getSnapshot().words.some(w => w.ayah === 2 && w.state === 'heard')).toBe(true);
    expect(t.s.placeAt(112, 2)).toBe(true);
    const s = t.s.getSnapshot();
    expect(at(t)).toMatchObject({ ayah: 2, position: 1 });
    expect(s.words.filter(w => w.ayah >= 2).every(w => w.state === 'hidden')).toBe(true);
    expect(s.words.filter(w => w.ayah === 1).every(w => w.state === 'heard')).toBe(true);
  });

  test('an āyah outside the span, or no sitting: nothing happens', async () => {
    const t = setup(IKHLAS_WORDS);
    expect(t.s.placeAt(112, 1)).toBe(false);
    await t.s.startRecite(REVIEW);
    expect(t.s.placeAt(2, 255)).toBe(false);
    expect(at(t)).toMatchObject({ ayah: 1, position: 1 });
  });
});

describe('the āyah being recited from memory, tapped', () => {
  const HIDDEN: ReciteWhere = { kind: 'mushaf', pages: [604], hidden: true };
  const stateOf = (t: ReturnType<typeof setup>, ayah: number) =>
    [...new Set(t.s.getSnapshot().words.filter(w => w.ayah === ayah).map(w => w.state))];

  test('shown; tapped again, hidden again; looked at either way', async () => {
    const t = setup(IKHLAS_WORDS, {}, true);
    await t.s.startRecite(HIDDEN);
    t.s.placeAt(112, 2);
    expect(stateOf(t, 2)).toEqual(['hidden']);
    expect(t.s.toggleAyahShown(112, 2)).toBe(true);
    expect(stateOf(t, 2)).toEqual(['peeked']);
    expect(t.s.getSnapshot().ayahs.get('112:2')).toBe('missed');
    expect(t.s.toggleAyahShown(112, 2)).toBe(true);
    expect(stateOf(t, 2)).toEqual(['hidden']);
    expect(t.s.getSnapshot().ayahs.get('112:2')).toBe('missed');
    // The others are untouched.
    expect(stateOf(t, 3)).toEqual(['hidden']);
  });

  test('an āyah already recited is not marked by being looked at', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    const all = windowsOf(IKHLAS);
    t.play(all.slice(0, Math.floor(all.length * 0.7)));
    expect(t.s.getSnapshot().ayahs.get('112:1')).toBe('knew');
    expect(t.s.toggleAyahShown(112, 1)).toBe(false);
    expect(t.s.getSnapshot().ayahs.get('112:1')).toBe('knew');
  });
});

describe('"Listening isn\'t working well here" is about the listening, not the reciter', () => {
  const silence = (n: number): ReciteWindow[] => {
    const w = windowsOf(IKHLAS)[0];
    return Array.from({ length: n }, () => ({ ...w, logp: new Float32Array(w.logp.length).fill(-20), speech: w.speech.map(() => 0) }));
  };

  test('falling silent, again and again, never says so', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    const all = windowsOf(IKHLAS);
    const part = Math.floor(all.length / 5);
    let stuckTimes = 0;
    // Recite a little, fall silent past the six seconds, four times over.
    for (let k = 0; k < 4; k++) {
      t.play(all.slice(k * part, (k + 1) * part));
      const before = t.s.getSnapshot().stuck;
      t.play(silence(20));
      if (!before && t.s.getSnapshot().stuck) stuckTimes += 1;
    }
    expect(stuckTimes).toBeGreaterThanOrEqual(3);
    expect(t.s.getSnapshot().phase).toBe('listening');
    expect(t.s.getSnapshot().stepAside).toBe(false);
  });
});

describe('continuing a sitting that ended unasked (plan E10)', () => {
  test('taken up where it was: the same place, what was heard still heard, the marks kept', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    const all = windowsOf(IKHLAS);
    const half = Math.floor(all.length / 2);
    t.play(all.slice(0, half));
    const before = t.s.getSnapshot();
    const heardBefore = before.words.filter(w => w.state === 'heard').length;
    expect(heardBefore).toBeGreaterThan(0);
    t.eng.interrupt();
    t.clock.advance(60_000);
    expect(t.s.getSnapshot().phase).toBe('idle');
    expect(t.s.getSnapshot().resumable?.cursor).toEqual(before.cursor);

    await t.s.continueRecite();
    const after = t.s.getSnapshot();
    expect(after.phase).toBe('listening');
    expect(after.resumable).toBeNull();
    expect(after.cursor).toEqual(before.cursor);
    expect(after.words.filter(w => w.state === 'heard').length).toBe(heardBefore);
    for (const [k, m] of before.ayahs) if (m !== 'unchecked') expect(after.ayahs.get(k)).toBe(m);
    // Nothing behind the place became a miss by being continued.
    expect([...after.ayahs.values()].filter(m => m === 'missed')).toEqual([...before.ayahs.values()].filter(m => m === 'missed'));
  });

  test('the offer goes after the hour, when turned down, and when a new sitting begins', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.play(windowsOf(IKHLAS).slice(0, 10));
    t.s.stopRecite('leave');
    expect(t.s.getSnapshot().resumable).not.toBeNull();
    t.clock.advance(3_600_000 + 1);
    expect(t.s.getSnapshot().resumable).toBeNull();
    await t.s.continueRecite();
    expect(t.s.getSnapshot().phase).toBe('idle');

    await t.s.startRecite(REVIEW);
    t.play(windowsOf(IKHLAS).slice(0, 10));
    t.s.stopRecite('leave');
    t.s.dismissResumable();
    expect(t.s.getSnapshot().resumable).toBeNull();

    await t.s.startRecite(REVIEW);
    t.s.stopRecite('leave');
    await t.s.startRecite(REVIEW);
    expect(t.s.getSnapshot().resumable).toBeNull();
  });

  test('Stop, the end and silence leave nothing to continue', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.play(windowsOf(IKHLAS).slice(0, 10));
    t.s.stopRecite('stop');
    expect(t.s.getSnapshot().resumable).toBeNull();
  });
});

describe('"Still reciting?" and "I said it" by place', () => {
  test('a voice answers as a tap does', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    t.clock.advance(1_800_000);
    expect(t.s.getSnapshot().stillReciting).toBe(true);
    t.play(windowsOf(IKHLAS).slice(0, 6));
    expect(t.s.getSnapshot().stillReciting).toBe(false);
    // Asked about again only after another half hour, not a minute later.
    t.clock.advance(120_000);
    expect(t.s.getSnapshot().phase).not.toBe('ended');
  });

  test('a word is found by its surah, āyah and position', async () => {
    const t = setup(IKHLAS_WORDS);
    await t.s.startRecite(REVIEW);
    const w = IKHLAS_WORDS[2];
    t.s.saidItAt(w.surah, w.ayah, w.position);
    expect(t.s.getSnapshot().words[2].state).toBe('heard');
    // A word that is not in the span changes nothing.
    const before = t.s.getSnapshot().cursor;
    t.s.saidItAt(2, 255, 1);
    expect(t.s.getSnapshot().cursor).toEqual(before);
  });
});

/**
 * The test page for scripts/recite-web.ts: listening (Recite) in a browser,
 * end to end — the browser engine (web/shims/recite.js: microphone,
 * resampling, the model in its worker) under the app's own session and
 * follower, on a recitation played into a fake microphone.
 *
 * ?model=<dir>&surah=<n>&ayahs=<count>. Results in (window as any).__recite.
 */
import { MihrabRecite, onReciteEvent } from '../../web/shims/recite.js';
import { createSession } from '../../../src/quran/recite/session';
import { expectedWords } from '../../../src/quran/recite/expected';

const params = new URLSearchParams(location.search);
const SURAH = Number(params.get('surah') || 67);
const AYAHS = Number(params.get('ayahs') || 5);
const MODEL = params.get('model') || '/model';

const out: any = { phase: 'idle', heard: 0, total: 0, windows: 0, longestTaskMs: 0, heardAt: [] };
(window as any).__recite = out;

try {
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) out.longestTaskMs = Math.max(out.longestTaskMs, Math.round(e.duration));
  }).observe({ type: 'longtask', buffered: true });
} catch {
  // No long-task timing in this browser.
}

function decode(b64: string, T: number) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer, 0, Math.min(T * 31, bytes.length / 4));
}

async function main() {
  const m = MihrabRecite;
  if (!m) throw new Error('no engine in this browser');
  const surah = await (await fetch(`/surah/${String(SURAH).padStart(3, '0')}.json`)).json();
  const words = expectedWords(surah.arabic.slice(0, AYAHS).map((text: any, i: number) => ({ surah: SURAH, ayah: i + 1, text })));
  out.total = words.length;
  let loaded = false;
  const engine = {
    modelPresent: () => true,
    async permission() {
      const p = await m.permission();
      return p === 'granted' || p === 'blocked' ? p : 'undetermined';
    },
    requestPermission: async () => ((await m.requestPermission()) === 'granted' ? 'granted' : 'blocked'),
    isLoaded: () => loaded,
    async load() {
      const t = performance.now();
      await m.load(MODEL);
      out.loadS = (performance.now() - t) / 1000;
      out.benchmarkS = await m.benchmark();
      loaded = true;
    },
    unload: () => {
      m.unload();
      loaded = false;
    },
    start: () => m.start(400, false),
    stop: () => m.stop(),
    onWindow: (cb: (arg0: { logp: Float32Array<ArrayBuffer>; T: any; speech: any; }) => void) =>
      onReciteEvent('reciteWindow', (w: { logp: string; T: number; speech: any; }) => {
        out.windows++;
        cb({ logp: decode(w.logp, w.T), T: w.T, speech: w.speech });
      }),
    onLevel: (cb: (arg0: any) => { level: any; }) => onReciteEvent('reciteLevel', (e: { level: any; }) => cb(e.level)),
    onInterrupted: (cb: () => any) => onReciteEvent('reciteInterrupted', () => cb()),
    onSilentInput: (cb: () => any) => onReciteEvent('reciteSilentInput', () => cb()),
  };
  const session: any = createSession({
    engine: engine as any,
    clock: { now: () => Date.now(), setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: (h: any) => clearTimeout(h) },
    wordsFor: async () => words,
  });
  const t0 = performance.now();
  const seen = new Set<any>();
  session.subscribe(() => {
    const s = session.getSnapshot();
    out.phase = s.phase;
    out.reason = s.reason;
    s.words.forEach((w: any, i: any) => {
      if (w.state === 'heard' && !seen.has(i)) {
        seen.add(i);
        out.heardAt.push([i, Math.round((performance.now() - t0) / 100) / 10]);
      }
    });
    out.heard = seen.size;
  });
  await session.startRecite({ kind: 'ayahs', surah: SURAH, from: 1, hidden: false });
  out.startedS = (performance.now() - t0) / 1000;
}

/**
 * ?parity=a,b,c: the worker scores <model>/win_<x>.f32 (16 kHz samples) and
 * the result is compared with <model>/win_<x>.py.f32, the Python reference's
 * log-probabilities for the same samples (tools/recite-t0/plain_ort.py).
 */
async function parity(names: string[]) {
  const worker = new Worker(new URL('../../web/shims/reciteWorker.js', import.meta.url));
  let id = 0;
  const ask: any = (msg: { type: string; url?: string; wave?: Float32Array<ArrayBuffer>; }, transfer = []) =>
    new Promise((resolve, reject) => {
      const my = ++id;
      worker.addEventListener('message', function on(e) {
        if (e.data.id !== my) return;
        worker.removeEventListener('message', on);
        if (e.data.ok) resolve(e.data);
        else reject(new Error(e.data.error));
      });
      worker.postMessage({ ...msg, id: my }, transfer);
    });
  await ask({ type: 'load', url: `${MODEL}/model.int8.onnx` });
  out.parity = {};
  for (const n of names) {
    const wave: any = new Float32Array(await (await fetch(`${MODEL}/win_${n}.f32`)).arrayBuffer());
    const want = new Float32Array(await (await fetch(`${MODEL}/win_${n}.py.f32`)).arrayBuffer());
    const got: any = await ask({ type: 'score', wave }, [wave.buffer]);
    let worst = 0;
    let argmaxSame = 0;
    const T = Math.min(got.T, want.length / 31);
    for (let t = 0; t < T; t++) {
      let ga = 0;
      let wa = 0;
      for (let k = 0; k < 31; k++) {
        const i = t * 31 + k;
        worst = Math.max(worst, Math.abs(got.logp[i] - want[i]));
        if (got.logp[i] > got.logp[t * 31 + ga]) ga = k;
        if (want[i] > want[t * 31 + wa]) wa = k;
      }
      if (ga === wa) argmaxSame++;
    }
    out.parity[n] = { T: got.T, pyT: want.length / 31, worst: Number(worst.toFixed(4)), argmaxSame: `${argmaxSame}/${T}` };
  }
  out.done = true;
}

const parityNames = params.get('parity');
(parityNames ? parity(parityNames.split(',')) : main()).catch(e => {
  out.error = String(e?.message ?? e);
});

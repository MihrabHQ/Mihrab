/**
 * `MihrabRecite` in a browser — Mihrab Web and the Windows/Linux app — in
 * place of src/native/mihrabRecite.ts (docs/quran-recite-build.md §3.5).
 * The same contract as MihrabReciteModule.kt, event for event, so the
 * session, the follower and every screen run unchanged:
 *
 *   reciteWindow       { logp: base64 float32 T×31, T, speech: number[] }
 *   reciteLevel        { level: 0..1 }, ten a second
 *   reciteInterrupted  { reason: 'system' | 'focus-lost' }
 *   reciteSilentInput  {} — ten seconds of exact digital silence
 *
 * The microphone is read by an AudioWorklet (reciteCapture.worklet.js) with
 * the browser's echo cancelling, noise suppression and gain control off —
 * the raw signal, as iOS's `.measurement` mode gives it — and resampled here
 * to 16 kHz (Firefox cannot record into a 16 kHz context). A six-second ring
 * holds it; every hop the last five seconds go to the model in a worker
 * (reciteWorker.js), so the page never waits for it. Per pause, a window is
 * scored only after half a second quieter than a tenth of the loud
 * reference, as on a slower phone.
 *
 * Nothing of the audio leaves the ring and the worker: no file, no log, no
 * request. The model is the app's own file: on Mihrab Web it is preloaded
 * beside the site (desktop/scripts/build-web.js), on Windows and Linux the
 * download manager fetches it as on a phone.
 */
import { desktop } from './desktop';
import { loudness } from '../../../src/quran/recite/fbank';

const SR = 16000;
const RING_S = 6;
const WINDOW_S = 5;
const VOCAB = 31;

const supported =
  typeof window !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia &&
  typeof AudioWorkletNode !== 'undefined' &&
  typeof WebAssembly === 'object' &&
  typeof Worker !== 'undefined';

// ── events ───────────────────────────────────────────────────────────────
const listeners = new Map();
function emit(event, body) {
  for (const cb of listeners.get(event) ?? []) {
    try {
      cb(body);
    } catch {
      // A listener's fault is its own.
    }
  }
}

/** The module's own events; a no-op where there is no module. */
export function onReciteEvent(event, cb) {
  if (!MihrabRecite) return () => {};
  let set = listeners.get(event);
  if (!set) listeners.set(event, (set = new Set()));
  set.add(cb);
  return () => set.delete(cb);
}

// ── the worker ───────────────────────────────────────────────────────────
let worker = null;
let nextId = 1;
const pending = new Map();
function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./reciteWorker.js', import.meta.url));
  worker.onmessage = e => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    if (e.data.ok) p.resolve(e.data);
    else p.reject(new Error(e.data.error));
  };
  worker.onerror = e => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'worker-failed'));
    pending.clear();
  };
  return worker;
}
function request(msg, transfer = []) {
  const w = getWorker();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage({ ...msg, id }, transfer);
  });
}

// ── resampling to 16 kHz: a windowed-sinc low-pass, streamed ─────────────
function makeResampler(inRate) {
  if (inRate === SR) return chunk => chunk;
  const ratio = inRate / SR; // input samples per output sample
  const cutoff = Math.min(1, SR / inRate) * (7800 / 8000); // of the input's Nyquist
  const half = Math.ceil(12 / cutoff); // taps on each side
  let pos = 0; // the next output's place, in input samples, from the history's start
  let buf = new Float32Array(0);
  const kernel = x => {
    if (x === 0) return cutoff;
    if (Math.abs(x) >= half) return 0;
    const px = Math.PI * x;
    const w = 0.42 + 0.5 * Math.cos(px / half) + 0.08 * Math.cos((2 * px) / half); // Blackman
    return (Math.sin(px * cutoff) / px) * w;
  };
  // The kernel at PHASES fractional offsets, taps -half+1 … half.
  const PHASES = 256;
  const taps = 2 * half;
  const table = new Float32Array(PHASES * taps);
  for (let p = 0; p < PHASES; p++) {
    for (let k = -half + 1; k <= half; k++) table[p * taps + (k + half - 1)] = kernel(k - p / PHASES);
  }
  return chunk => {
    // History (what the next outputs still need) + the new chunk.
    const all = new Float32Array(buf.length + chunk.length);
    all.set(buf);
    all.set(chunk, buf.length);
    const out = [];
    // An output needs `half` samples after it.
    while (pos + half < all.length) {
      const c = Math.floor(pos);
      const row = Math.min(PHASES - 1, Math.round((pos - c) * PHASES)) * taps;
      let s = 0;
      for (let k = -half + 1; k <= half; k++) {
        const i = c + k;
        if (i >= 0) s += all[i] * table[row + k + half - 1];
      }
      out.push(s);
      pos += ratio;
    }
    // Keep what the next outputs still need.
    const keepFrom = Math.max(0, Math.floor(pos) - half);
    buf = all.slice(keepFrom);
    pos -= keepFrom;
    return Float32Array.from(out);
  };
}

// ── the session ──────────────────────────────────────────────────────────
const ring = new Float32Array(SR * RING_S);
let written = 0;
let lastScored = 0;
let reference = 0.02;
let running = false;
let loaded = false;
let stream = null;
let ctx = null;
let node = null;
let source = null;
let hopTimer = null;
let zeroSince = -1;
let sinceLevel = 0;
let levelSum = 0;

function toBase64(f32) {
  const bytes = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function ingest(samples) {
  let allZero = true;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    ring[(written + i) % ring.length] = v;
    levelSum += v * v;
    if (v !== 0) allZero = false;
  }
  written += samples.length;
  sinceLevel += samples.length;
  if (sinceLevel >= SR / 10) {
    const rms = Math.sqrt(levelSum / sinceLevel);
    emit('reciteLevel', { level: Math.min(1, rms / Math.max(reference, 1e-4)) });
    sinceLevel = 0;
    levelSum = 0;
  }
  const now = performance.now();
  if (allZero && samples.length > 0) {
    if (zeroSince < 0) zeroSince = now;
    else if (now - zeroSince > 10_000) {
      emit('reciteSilentInput', {});
      zeroSince = now;
    }
  } else zeroSince = -1;
}

async function hop(hopMs, perPause) {
  if (!running) return;
  const t0 = performance.now();
  try {
    const total = written;
    const n = Math.min(total, SR * WINDOW_S);
    if (n >= SR / 2 && total > lastScored) {
      const wave = new Float32Array(n);
      for (let i = 0; i < n; i++) wave[i] = ring[(total - n + i) % ring.length];
      const loud = loudness(wave, n % (SR / 10), n);
      const sorted = [...loud].sort((a, b) => a - b);
      const top = sorted.length ? sorted[Math.floor(0.95 * (sorted.length - 1))] : 0;
      reference = Math.max(reference * 0.98, top, 0.02);
      const quietTail = loud.length >= 5 && loud.slice(-5).every(v => v < 0.1 * reference);
      if (!perPause || quietTail) {
        const r = await request({ type: 'score', wave }, [wave.buffer]);
        if (running && r.T > 0) {
          emit('reciteWindow', { logp: toBase64(r.logp), T: r.T, speech: loud });
          lastScored = total;
        }
      }
    }
  } catch {
    // A hop that failed is a hop missed; the next one tries again.
  }
  if (!running) return;
  const spent = performance.now() - t0;
  hopTimer = setTimeout(() => void hop(hopMs, perPause), Math.max(10, hopMs - spent));
}

function interrupted(reason) {
  if (!running) return;
  stopNow();
  emit('reciteInterrupted', { reason });
}

function stopNow() {
  running = false;
  if (hopTimer) clearTimeout(hopTimer);
  hopTimer = null;
  try {
    node?.port.close();
    node?.disconnect();
    source?.disconnect();
  } catch {
    // Already gone.
  }
  node = null;
  source = null;
  for (const t of stream?.getTracks() ?? []) {
    t.onended = null;
    t.stop();
  }
  stream = null;
  if (ctx) {
    ctx.onstatechange = null;
    void ctx.close().catch(() => undefined);
  }
  ctx = null;
  ring.fill(0);
}

function reject(code) {
  return Promise.reject(Object.assign(new Error(code), { code }));
}

async function noiseWave(seconds) {
  // A fixed, speech-free signal: Gaussian noise, the same every time.
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const w = new Float32Array(SR * seconds);
  for (let i = 0; i < w.length; i++) {
    const u = Math.max(rnd(), 1e-12);
    w[i] = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()) * 0.05;
  }
  return w;
}

export const MihrabRecite = supported
  ? {
      async permission() {
        try {
          const s = await navigator.permissions.query({ name: 'microphone' });
          return s.state === 'granted' ? 'granted' : s.state === 'denied' ? 'blocked' : 'undetermined';
        } catch {
          // Not every browser can be asked (Firefox before 125): it asks itself on start.
          return 'undetermined';
        }
      },
      async requestPermission() {
        try {
          const s = await navigator.mediaDevices.getUserMedia({ audio: true });
          for (const t of s.getTracks()) t.stop();
          return 'granted';
        } catch (e) {
          // No microphone at all is not a refusal: starting says so.
          return e?.name === 'NotFoundError' || e?.name === 'NotReadableError' ? 'granted' : 'blocked';
        }
      },
      async load(dir) {
        const d = desktop();
        const url = d ? d.fs.fileUrl(`${dir}/model.int8.onnx`) : `${dir}/model.int8.onnx`;
        try {
          await request({ type: 'load', url });
        } catch (e) {
          throw Object.assign(new Error('load-failed'), { code: 'load-failed', detail: e.message });
        }
        loaded = true;
        return VOCAB;
      },
      unload() {
        stopNow();
        loaded = false;
        if (worker) {
          worker.terminate();
          worker = null;
          for (const p of pending.values()) p.reject(new Error('unloaded'));
          pending.clear();
        }
      },
      async benchmark() {
        if (!loaded) throw new Error('not-loaded');
        const times = [];
        for (let i = 0; i < 3; i++) {
          const wave = await noiseWave(2);
          const t0 = performance.now();
          await request({ type: 'score', wave }, [wave.buffer]);
          times.push((performance.now() - t0) / 1000);
        }
        times.sort((a, b) => a - b);
        return times[1];
      },
      async start(hopMs, perPause) {
        if (running) return reject('busy');
        if (!loaded) return reject('not-loaded');
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          });
        } catch (e) {
          stream = null;
          if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') return reject('no-permission');
          if (e?.name === 'NotReadableError' || e?.name === 'AbortError') return reject('busy');
          return reject('no-input');
        }
        try {
          ctx = new AudioContext();
          await ctx.audioWorklet.addModule(new URL('./reciteCapture.worklet.js', import.meta.url));
          source = ctx.createMediaStreamSource(stream);
          node = new AudioWorkletNode(ctx, 'mihrab-recite-capture', { numberOfInputs: 1, numberOfOutputs: 1 });
          // Silent: the node writes nothing to its output; connected only so it is pulled.
          source.connect(node);
          node.connect(ctx.destination);
          if (ctx.state === 'suspended') await ctx.resume();
        } catch {
          stopNow();
          return reject('no-input');
        }
        const resample = makeResampler(ctx.sampleRate);
        written = 0;
        lastScored = 0;
        zeroSince = -1;
        sinceLevel = 0;
        levelSum = 0;
        running = true;
        node.port.onmessage = e => {
          if (running) ingest(resample(e.data));
        };
        for (const t of stream.getAudioTracks()) t.onended = () => interrupted('system');
        // Safari: a call or Siri takes the audio; the context says so.
        ctx.onstatechange = () => {
          if (ctx?.state === 'interrupted') interrupted('focus-lost');
        };
        hopTimer = setTimeout(() => void hop(hopMs, perPause), hopMs);
        return undefined;
      },
      stop() {
        stopNow();
      },
      addListener() {},
      removeListeners() {},
    }
  : null;

/** For tests: the resampler on its own. */
export const _makeResamplerForTests = makeResampler;

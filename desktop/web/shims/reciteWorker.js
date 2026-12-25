/**
 * The recitation model off the page's thread (shims/recite.js): features
 * (src/quran/recite/fbank.ts, the phones' recipe) and ONNX Runtime's
 * WebAssembly build, one thread. A window of 16 kHz samples in, the model's
 * log-probabilities (T × 31) out — as MihrabReciteModule.kt's `score`.
 *
 * Nothing leaves this worker but those numbers: no audio is kept, logged or
 * sent. onnxruntime-web carries no telemetry and is loaded from this site
 * only (its WebAssembly file is emitted beside the bundle by webpack).
 */
/* eslint-env worker */
import * as ort from 'onnxruntime-web/wasm';
import { BINS, computeFbank } from '../../../src/quran/recite/fbank';

ort.env.wasm.numThreads = self.crossOriginIsolated ? 2 : 1;
ort.env.wasm.proxy = false;
ort.env.logLevel = 'error';

let session = null;

async function load(url) {
  if (session) return;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`load-failed:HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
}

async function score(wave) {
  if (!session) throw new Error('not-loaded');
  const feats = computeFbank(wave, wave.length);
  const frames = feats.length / BINS;
  if (frames === 0) return { logp: new Float32Array(0), T: 0 };
  const x = new ort.Tensor('float32', feats, [1, frames, BINS]);
  const lens = new ort.Tensor('int64', BigInt64Array.from([BigInt(frames)]), [1]);
  const out = await session.run({ x, x_lens: lens });
  const lp = out[session.outputNames[0]];
  const ln = Number(out[session.outputNames[1]].data[0]);
  const T = Math.min(ln, Math.floor(lp.data.length / 31));
  const logp = new Float32Array(lp.data.subarray(0, T * 31));
  x.dispose?.();
  lens.dispose?.();
  for (const k of session.outputNames) out[k].dispose?.();
  return { logp, T };
}

self.onmessage = async e => {
  const { id, type } = e.data;
  try {
    if (type === 'load') {
      await load(e.data.url);
      self.postMessage({ id, ok: true });
    } else if (type === 'score') {
      const { logp, T } = await score(e.data.wave);
      self.postMessage({ id, ok: true, logp, T }, { transfer: [logp.buffer] });
    } else if (type === 'unload') {
      await session?.release?.();
      session = null;
      self.postMessage({ id, ok: true });
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message ?? err) });
  }
};

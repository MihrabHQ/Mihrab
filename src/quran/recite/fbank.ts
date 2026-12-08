/**
 * The recitation model's features in JavaScript: 80 Kaldi-style log mel
 * filter banks every 10 ms. A line-for-line port of ReciteFbank.kt
 * (android/app/src/main/java/com/prayer_times/recite/), itself a port of
 * `fbank` in tools/recite-t0/plain_ort.py, the model card's recipe: 25 ms
 * frames with reflected edges, the DC removed per frame, pre-emphasis 0.97,
 * a Povey window, a 512-point FFT, mel banks from 20 Hz to 7.6 kHz, the log
 * floored at float32's epsilon.
 *
 * Used where there is no native module: the browser and the Windows/Linux
 * app (desktop/web/shims/reciteWorker.js). __tests__/reciteFbank.test.ts holds
 * it to __tests__/fixtures/recite/fbank.json, the same fixture the Kotlin
 * port answers to, to a thousandth of a log unit.
 */
export const SAMPLE_RATE = 16000;
export const SHIFT = 160;
export const LENGTH = 400;
export const FFT = 512;
export const BINS = 80;
const PREEMPH = Math.fround(0.97);
/** numpy's float32 eps (Math.ulp(1.0f)). */
const EPS = 2 ** -23;

const mel = (f: number) => 1127.0 * Math.log(1.0 + f / 700.0);

let banksCache: Float32Array | null = null;
/** BINS × FFT/2, row-major. */
export function banks(): Float32Array {
  if (banksCache) return banksCache;
  const bins = FFT / 2;
  const width = SAMPLE_RATE / FFT;
  const lo = mel(20.0);
  const hi = mel(SAMPLE_RATE / 2.0 - 400.0);
  const delta = (hi - lo) / (BINS + 1);
  const out = new Float32Array(BINS * bins);
  for (let b = 0; b < BINS; b++) {
    const left = lo + b * delta;
    const center = lo + (b + 1) * delta;
    const right = lo + (b + 2) * delta;
    for (let i = 0; i < bins; i++) {
      const m = mel(width * i);
      if (m > left && m < right) {
        out[b * bins + i] = m <= center ? (m - left) / (center - left) : (right - m) / (right - center);
      }
    }
  }
  banksCache = out;
  return out;
}

let windowCache: Float32Array | null = null;
function povey(): Float32Array {
  if (windowCache) return windowCache;
  const w = new Float32Array(LENGTH);
  for (let i = 0; i < LENGTH; i++) w[i] = Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (LENGTH - 1)), 0.85);
  windowCache = w;
  return w;
}

const cosT = new Float64Array(FFT / 2);
const sinT = new Float64Array(FFT / 2);
for (let k = 0; k < FFT / 2; k++) {
  cosT[k] = Math.cos((2 * Math.PI * k) / FFT);
  sinT[k] = -Math.sin((2 * Math.PI * k) / FFT);
}
const rev = new Int32Array(FFT);
for (let i = 0; i < FFT; i++) {
  let x = i;
  let y = 0;
  for (let r = 0; r < 9; r++) {
    y = (y << 1) | (x & 1);
    x >>= 1;
  }
  rev[i] = y;
}

/** Frames of a wave of n samples. */
export function frameCount(n: number): number {
  return Math.floor((n + SHIFT / 2) / SHIFT);
}

/** Features of `wave[0 until n]`: frameCount(n) × BINS, row-major. */
export function computeFbank(wave: Float32Array, n: number = wave.length): Float32Array {
  const t = frameCount(n);
  const out = new Float32Array(t * BINS);
  if (n === 0) return out;
  const fr = new Float32Array(LENGTH);
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  const bins = FFT / 2;
  const power = new Float32Array(bins);
  const bk = banks();
  const win = povey();
  for (let f = 0; f < t; f++) {
    // The frame, reflected at both edges (numpy's index arithmetic, exactly).
    let sum = 0.0;
    for (let j = 0; j < LENGTH; j++) {
      let idx = f * SHIFT + SHIFT / 2 - LENGTH / 2 + j;
      if (idx < 0) idx = -idx - 1;
      if (idx >= n) idx = 2 * n - 1 - idx;
      idx = Math.min(Math.max(idx, 0), n - 1);
      fr[j] = wave[idx];
      sum += fr[j];
    }
    const mean = Math.fround(sum / LENGTH);
    for (let j = 0; j < LENGTH; j++) fr[j] = fr[j] - mean;
    // Pre-emphasis, last to first so each sample still sees its original neighbour.
    for (let j = LENGTH - 1; j >= 1; j--) fr[j] = fr[j] - Math.fround(PREEMPH * fr[j - 1]);
    fr[0] = fr[0] * Math.fround(1 - PREEMPH);
    for (let j = 0; j < FFT; j++) {
      re[rev[j]] = j < LENGTH ? Math.fround(fr[j] * win[j]) : 0.0;
      im[rev[j]] = 0.0;
    }
    for (let size = 2; size <= FFT; size *= 2) {
      const half = size / 2;
      const step = FFT / size;
      for (let start = 0; start < FFT; start += size) {
        for (let k = 0; k < half; k++) {
          const c = cosT[k * step];
          const s = sinT[k * step];
          const a = start + k;
          const b = a + half;
          const tr = re[b] * c - im[b] * s;
          const ti = re[b] * s + im[b] * c;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
    for (let k = 0; k < bins; k++) power[k] = re[k] * re[k] + im[k] * im[k];
    for (let b = 0; b < BINS; b++) {
      let e = 0;
      const row = b * bins;
      for (let k = 0; k < bins; k++) e = Math.fround(e + Math.fround(power[k] * bk[row + k]));
      out[f * BINS + b] = Math.log(Math.max(e, EPS));
    }
  }
  return out;
}

/** Loudness (RMS) of each 100 ms of `wave[from until to]`, for the session's speech check. */
export function loudness(wave: Float32Array, from: number, to: number): number[] {
  const step = SAMPLE_RATE / 10;
  const count = Math.floor((to - from) / step);
  const out: number[] = new Array(count);
  for (let i = 0; i < count; i++) {
    let s = 0.0;
    const a = from + i * step;
    for (let j = a; j < a + step; j++) s += wave[j] * wave[j];
    out[i] = Math.sqrt(s / step);
  }
  return out;
}

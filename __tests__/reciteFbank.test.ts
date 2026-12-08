/**
 * The features the browser and the Windows/Linux app give the recitation
 * model must be the ones it was trained and measured on: the fixture is
 * tools/recite-t0/plain_ort.py's `fbank` for a made-up 1.3 s signal
 * (export_fbank.py), the same one the Kotlin port answers to
 * (contract-tests/kotlin, ReciteFbankTest.kt).
 */
import { readFileSync } from 'fs';
import path from 'path';
import { BINS, computeFbank, frameCount, loudness } from '../src/quran/recite/fbank';

const fx = JSON.parse(readFileSync(path.join(__dirname, 'fixtures', 'recite', 'fbank.json'), 'utf8'));
const floats = (b64: string) => {
  const b = Buffer.from(b64, 'base64');
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};

test('matches the Python to a thousandth of a log unit', () => {
  const wave = floats(fx.wave);
  const want = floats(fx.feats);
  expect(wave.length).toBe(fx.samples);
  expect(frameCount(wave.length)).toBe(fx.frames);
  expect(fx.bins).toBe(BINS);
  const got = computeFbank(wave);
  expect(got.length).toBe(want.length);
  let worst = 0;
  for (let i = 0; i < want.length; i++) worst = Math.max(worst, Math.abs(want[i] - got[i]));
  expect(worst).toBeLessThan(1e-3);
});

test('loudness is per tenth of a second', () => {
  const wave = new Float32Array(16000).map((_, i) => (i < 8000 ? 0.5 : 0));
  const l = loudness(wave, 0, 16000);
  expect(l).toHaveLength(10);
  expect(l[0]).toBeCloseTo(0.5, 9);
  expect(l[9]).toBe(0);
});

test('a window shorter than a frame still gives its frames, and nothing gives nothing', () => {
  expect(computeFbank(new Float32Array(0))).toHaveLength(0);
  expect(computeFbank(new Float32Array(100)).length).toBe(frameCount(100) * BINS);
});

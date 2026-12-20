/**
 * SHA-256 of a text's UTF-8 bytes, as lowercase hex — in plain JavaScript,
 * so it is the same on the phone, in the browser and under Jest, and needs
 * no file to hash (the native hash this app has elsewhere is of a file).
 *
 * For holding a downloaded method pack to the hash a signed index names
 * (`providers/methodPacks`). Not for secrets and not for speed: about a
 * megabyte is the most it is given, once, off the first frame.
 */
import { utf8Encode } from '../sync/secureRandom';

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** The message with its padding: a 1 bit, zeros, and the length in bits as 64 bits, to a multiple of 64 bytes. */
function padded(bytes: Uint8Array): DataView {
  const length = bytes.length;
  const out = new Uint8Array((((length + 8) >> 6) + 1) << 6);
  out.set(bytes);
  out[length] = 0x80;
  const view = new DataView(out.buffer);
  view.setUint32(out.length - 8, Math.floor(length / 0x20000000));
  view.setUint32(out.length - 4, (length << 3) >>> 0);
  return view;
}

const start = () => new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);

/** The blocks of `view` from `from` up to `to` (byte offsets, multiples of 64), folded into `h`. */
function fold(view: DataView, h: Uint32Array, w: Uint32Array, from: number, to: number): void {
  for (let offset = from; offset < to; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15];
      const b = w[i - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const t1 = (hh + s1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    h[0] += a;
    h[1] += b;
    h[2] += c;
    h[3] += d;
    h[4] += e;
    h[5] += f;
    h[6] += g;
    h[7] += hh;
  }
}

function hex(h: Uint32Array): string {
  let out = '';
  for (let i = 0; i < 8; i++) out += h[i].toString(16).padStart(8, '0');
  return out;
}

export function sha256Bytes(bytes: Uint8Array): string {
  const view = padded(bytes);
  const h = start();
  fold(view, h, new Uint32Array(64), 0, view.byteLength);
  return hex(h);
}

export function sha256Hex(text: string): string {
  return sha256Bytes(utf8Encode(text));
}

/** How much is hashed between two breaths (`sha256HexInSteps`): a few milliseconds of a phone's engine. */
const STEP_BYTES = 64 * 1024;

/**
 * `sha256Hex`, giving the thread back between steps: a megabyte hashed in
 * one go is most of a second in which the app answers no touch that
 * JavaScript handles, and Diyanet's method pack is more than a megabyte.
 */
export async function sha256HexInSteps(text: string, breathe: () => Promise<void> = () => new Promise<void>(r => setTimeout(r, 0))): Promise<string> {
  const view = padded(utf8Encode(text));
  const h = start();
  const w = new Uint32Array(64);
  for (let from = 0; from < view.byteLength; from += STEP_BYTES) {
    if (from > 0) await breathe();
    fold(view, h, w, from, Math.min(view.byteLength, from + STEP_BYTES));
  }
  return hex(h);
}

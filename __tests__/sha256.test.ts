/** SHA-256 in plain JavaScript (src/utils/sha256.ts), against Node's. */
import { createHash, randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { sha256Bytes, sha256Hex } from '../src/utils/sha256';

const node = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

describe('sha256', () => {
  it('gives the published answers', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('is Node’s at every length around a block’s edge, and on text that is not ASCII', () => {
    for (const n of [1, 54, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 65537]) {
      const b = randomBytes(n);
      expect(sha256Bytes(new Uint8Array(b))).toBe(node(b));
    }
    const text = 'العشاء · ʿIshāʾ · 礼拜 · \u{1F54C}\n';
    expect(sha256Hex(text)).toBe(node(text));
  });
  it('is the hash mihrab-methods’ index names for a real pack', () => {
    const pack = fs.readFileSync(path.join(__dirname, 'fixtures/methodPacks/tatarstan-r1.js'), 'utf8');
    expect(sha256Hex(pack)).toBe('c636e16a2b9ab7e064f4579253c000a5183b1a483f963acef2723dd5bcaad54a');
    expect(sha256Hex(pack)).toBe(node(pack));
  });
});

/**
 * The keys a method pack's index is trusted by (src/providers/methodPackKeys.ts):
 * they are the ones mihrab-methods signs with, and the check takes exactly
 * what that repository's signing tool writes and nothing else.
 */
import { createHash, createPublicKey, generateKeyPairSync, sign } from 'crypto';
import { METHOD_PACK_KEYS, methodPackIndexSigned } from '../src/providers/methodPackKeys';

const raw = (key: ReturnType<typeof createPublicKey>) =>
  (key.export({ format: 'der', type: 'spki' }) as Buffer).subarray(-32).toString('base64');
const idOf = (b64: string) => createHash('sha256').update(Buffer.from(b64, 'base64')).digest('hex').slice(0, 16);

/** A signature file as mihrab-methods' scripts/packs-sign.mjs writes it. */
function signed(indexText: string, privateKey: Parameters<typeof sign>[2], publicKey: ReturnType<typeof createPublicKey>) {
  const bytes = Buffer.from(indexText, 'utf8');
  return {
    v: 1,
    alg: 'ed25519',
    keyId: idOf(raw(publicKey)),
    serial: JSON.parse(indexText).serial,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    signature: sign(null, bytes, privateKey).toString('base64'),
  };
}

describe('the keys', () => {
  it('are two, the signing key and the spare, each under the id its bytes give', () => {
    expect(Object.keys(METHOD_PACK_KEYS)).toEqual(['3e926ea4d6bc3bdc', '2e4e9b9fdda14186']);
    for (const [id, key] of Object.entries(METHOD_PACK_KEYS)) {
      expect(Buffer.from(key, 'base64')).toHaveLength(32);
      expect(idOf(key)).toBe(id);
    }
  });
});

describe('an index is trusted by its signature', () => {
  const mine = generateKeyPairSync('ed25519');
  const other = generateKeyPairSync('ed25519');
  const keys = { [idOf(raw(mine.publicKey))]: raw(mine.publicKey) };
  const index = JSON.stringify({ v: 1, serial: 7, global: '__mihrabPack', packs: { tatarstan: { revision: 2, sha256: 'a'.repeat(64) } }, revoked: [] }, null, 1) + '\n';
  const sig = signed(index, mine.privateKey, mine.publicKey);

  it('takes what the signing tool writes, under a key it carries', () => {
    expect(methodPackIndexSigned(index, sig, keys)).toBe(true);
    // through a file and back
    expect(methodPackIndexSigned(index, JSON.parse(JSON.stringify(sig)), keys)).toBe(true);
  });

  it('refuses the index changed by a byte, a pack’s hash swapped, or whitespace', () => {
    expect(methodPackIndexSigned(index.replace('"revision": 2', '"revision": 3'), sig, keys)).toBe(false);
    expect(methodPackIndexSigned(index.replace('a'.repeat(64), 'b'.repeat(64)), sig, keys)).toBe(false);
    expect(methodPackIndexSigned(index.trimEnd(), sig, keys)).toBe(false);
  });

  it('refuses a key it does not carry, even one that signs well, and none of ours by default', () => {
    expect(methodPackIndexSigned(index, signed(index, other.privateKey, other.publicKey), keys)).toBe(false);
    // another key's signature under our key's id
    expect(methodPackIndexSigned(index, { ...signed(index, other.privateKey, other.publicKey), keyId: sig.keyId }, keys)).toBe(false);
    // the app's own list is not this test's key
    expect(methodPackIndexSigned(index, sig)).toBe(false);
    expect(methodPackIndexSigned(index, { ...sig, keyId: 'constructor' }, keys)).toBe(false);
  });

  it('refuses a signature for another serial, and anything that is not a signature', () => {
    const later = index.replace('"serial": 7', '"serial": 8');
    // the newer index with the older index's signature file beside it
    expect(methodPackIndexSigned(later, sig, keys)).toBe(false);
    // a signature that holds over the bytes but names another serial
    expect(methodPackIndexSigned(index, { ...sig, serial: 8 }, keys)).toBe(false);
    for (const bad of [null, undefined, 'x', 7, {}, { ...sig, alg: 'none' }, { ...sig, v: 2 }, { ...sig, signature: 'AAAA' }, { ...sig, signature: 5 }]) {
      expect(methodPackIndexSigned(index, bad, keys)).toBe(false);
    }
    expect(methodPackIndexSigned('not json', signed('{"serial":1}', mine.privateKey, mine.publicKey), keys)).toBe(false);
  });
});

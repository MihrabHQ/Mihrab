/**
 * Whose word a method pack is: the keys the index of packs may be signed with.
 *
 * ── WHAT A PACK IS, AND WHY IT IS HELD TO A KEY ───────────────────────
 *
 * mihrab-methods publishes each authority's method as a file of code
 * (`packs/` there; its docs/packs.md is the contract), so that a new
 * revision of a method can reach an installed app without a new version of
 * the app. That is code this app would RUN, to compute prayer times. A
 * correction list is held to its shape — an entry moves a time by one
 * minute and no more, whoever wrote it. Nothing about a pack's shape says
 * what it does, so a pack is taken only as the file a SIGNED index names,
 * and the app carries the keys.
 *
 * The private half of the first key is in the `method-packs` environment of
 * MihrabHQ/mihrab-methods, which gives it to one signing job on `main` after
 * the maintainer's approval: nothing that can push to that repository can
 * sign by itself. The second is a spare whose private half is kept offline;
 * if the first is lost or exposed the index is signed with the spare, and
 * the first is taken out of this list in the next release.
 *
 * Nothing loads a pack yet: this file is the keys and the check, so that
 * the app that first reads packs already carries what it trusts them by.
 *
 * Ed25519, by TweetNaCl, as the Hadith manifest's is (`hadith/manifestKeys`).
 */
import nacl from 'tweetnacl';
import { fromBase64, utf8Encode } from '../sync/secureRandom';

/**
 * Public keys by id, base64 of the 32 raw bytes. The id is the first
 * sixteen hex digits of the SHA-256 of those bytes — what
 * `packs/keys.json` in mihrab-methods lists, and what a signature names.
 */
export const METHOD_PACK_KEYS: Readonly<Record<string, string>> = {
  // the signing key (the `method-packs` environment)
  '3e926ea4d6bc3bdc': 'P+hcS9Q3NVR8gh/GsAL0KkUcJFJckphLKdCKbmq8784=',
  // the spare (offline)
  '2e4e9b9fdda14186': 'zuQfSp7rcz0VLEBtRBBjefF1wXbvFrrJyzFdABNqW5E=',
};

/** `packs/index.sig.json`, as mihrab-methods' `scripts/packs-sign.mjs` writes it. */
export type MethodPackSignature = {
  v: 1;
  alg: 'ed25519';
  keyId: string;
  serial: number;
  sha256: string;
  signature: string;
};

/**
 * Is `signature` one of our keys' over exactly this text of the index, and
 * for the serial the index carries? Never throws: anything malformed is
 * simply not a signature.
 *
 * The serial is checked here because it is what a later index is refused
 * by: a signature file of one index beside the text of another is not that
 * index's.
 */
export function methodPackIndexSigned(
  indexText: string,
  signature: unknown,
  keys: Readonly<Record<string, string>> = METHOD_PACK_KEYS,
): boolean {
  try {
    const s = signature as MethodPackSignature | null;
    if (
      !s ||
      typeof s !== 'object' ||
      s.v !== 1 ||
      s.alg !== 'ed25519' ||
      typeof s.keyId !== 'string' ||
      typeof s.signature !== 'string' ||
      typeof s.serial !== 'number'
    ) {
      return false;
    }
    const ours = Object.prototype.hasOwnProperty.call(keys, s.keyId) ? keys[s.keyId] : undefined;
    if (ours === undefined) return false;
    const publicKey = fromBase64(ours);
    const sig = fromBase64(s.signature);
    if (publicKey.length !== nacl.sign.publicKeyLength || sig.length !== nacl.sign.signatureLength) return false;
    if (!nacl.sign.detached.verify(utf8Encode(indexText), sig, publicKey)) return false;
    const serial = (JSON.parse(indexText) as { serial?: unknown }).serial;
    return typeof serial === 'number' && serial === s.serial;
  } catch {
    return false;
  }
}

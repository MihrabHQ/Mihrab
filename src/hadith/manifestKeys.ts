/**
 * Whose word the Hadith manifest is: the keys it may be signed with.
 *
 * ── WHY A SIGNATURE, WHEN THE PACKS COME OVER HTTPS ───────────────────
 *
 * Every pack is fetched from this project's own release, and the
 * manifest beside it names each pack's SHA-256. But the manifest came
 * from the same place as the packs: whoever could put a changed pack in
 * that release could put a changed manifest beside it, and the app had
 * nothing of its own to hold either to (security review, December 2026).
 *
 * The muṣḥaf files are held to digests the app carries (`riwayahPins.ts`).
 * That cannot be done here: a pack is CORRECTED in place, and a correction
 * has to reach the packs already on a device without an update of the app
 * (`packUpdates.ts`). So the app carries a KEY instead, the manifest is
 * signed with it (`scripts/hadith/sign-manifest.ts`, at publishing), and
 * a pack is taken from our copy only as the file a signed manifest names.
 * The private half is not in this repository or in its CI: it is in the
 * maintainer's Keychain, so that a compromise of the repository is not a
 * compromise of the key.
 *
 * TWO KEYS, EITHER OF WHICH WILL DO. The second is a spare whose private
 * half is kept offline; if the first is lost or exposed the manifest is
 * signed with the spare, and the first is taken out of this list in the
 * next release. An app that knew only one key would be stranded by its
 * loss.
 *
 * Ed25519, by TweetNaCl, which the app already carries.
 */
import nacl from 'tweetnacl';
import { fromBase64, utf8Encode } from '../sync/secureRandom';

/** Public keys by id, base64. The id is what a signature names. */
export const HADITH_MANIFEST_KEYS: Readonly<Record<string, string>> = {
  '2026a': 'btqDBLR5Pic1mJ9YGEXrUqqTj6qj8OCSsh0av9BM528=',
  '2026b': 'z7uvATnFN05KRYggdXZ281HzH927eYh7dW7UG2+uTHs=',
};

/** `manifest.json.sig`, as `sign-manifest.ts` writes it. */
export type ManifestSignature = { v: 1; alg: 'ed25519'; key: string; sig: string };

/**
 * Is `signature` one of our keys' over exactly this text? Never throws:
 * anything malformed is simply not a signature.
 */
export function manifestSigned(
  text: string,
  signature: unknown,
  keys: Readonly<Record<string, string>> = HADITH_MANIFEST_KEYS,
): boolean {
  try {
    const s = signature as ManifestSignature | null;
    if (!s || typeof s !== 'object' || s.alg !== 'ed25519' || typeof s.key !== 'string' || typeof s.sig !== 'string') {
      return false;
    }
    const ours = Object.prototype.hasOwnProperty.call(keys, s.key) ? keys[s.key] : undefined;
    if (ours === undefined) return false;
    const publicKey = fromBase64(ours);
    const sig = fromBase64(s.sig);
    if (publicKey.length !== nacl.sign.publicKeyLength || sig.length !== nacl.sign.signatureLength) return false;
    return nacl.sign.detached.verify(utf8Encode(text), sig, publicKey);
  } catch {
    return false;
  }
}

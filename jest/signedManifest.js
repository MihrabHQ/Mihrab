/**
 * A Hadith manifest signed for tests: a key of the tests' own, so nothing
 * here needs (or could use) the key the app's manifests are signed with.
 *
 * In a test file:
 *
 *   jest.mock('../src/hadith/manifestKeys', () => require('../jest/signedManifest').mockManifestKeys());
 *
 * and answer `manifest.json.sig` with `signatureText(manifestText)`.
 */
/* eslint-env jest, node */
const nacl = require('tweetnacl');

const pair = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(7));
const b64 = u => Buffer.from(u).toString('base64');
const TEST_KEYS = { test: b64(pair.publicKey) };

/** `manifest.json.sig` for this exact text. */
function signatureText(text) {
  const sig = nacl.sign.detached(new Uint8Array(Buffer.from(text, 'utf8')), pair.secretKey);
  return JSON.stringify({ v: 1, alg: 'ed25519', key: 'test', sig: b64(sig) });
}

/** The real module, verifying against the tests' key. */
function mockManifestKeys() {
  const actual = jest.requireActual('../src/hadith/manifestKeys');
  return { ...actual, manifestSigned: (text, signature) => actual.manifestSigned(text, signature, TEST_KEYS) };
}

/**
 * For tests of how a pack TRAVELS, which do not care which file it is: a
 * signed manifest naming every pack those tests fetch, each as `ANY_SHA`.
 * The test makes its file store's `hash` answer `ANY_SHA` too. Tests of
 * which file a pack must be build their own manifest (hadithPackUpdates,
 * hadithSignedManifest).
 */
const ANY_SHA = '0'.repeat(64);
const any = { bytes: 1000, sha256: ANY_SHA };
const ANY_MANIFEST_TEXT = JSON.stringify({
  v: 1,
  henc: {
    starter: { langs: { en: any } },
    'cat-2': { langs: { en: any, de: any, fr: any, sv: any } },
  },
  books: { bukhari: any, muslim: any, malik: any, tirmidhi: any },
  nawawi: any,
  categories: {},
});
const MANIFEST_URL = 'https://github.com/MihrabHQ/Mihrab/releases/download/data-hadith-v1/manifest.json';

/** The answer to a request for that manifest or its signature; null for any other URL. */
function answerSigned(url) {
  const text = url === MANIFEST_URL ? ANY_MANIFEST_TEXT : url === `${MANIFEST_URL}.sig` ? signatureText(ANY_MANIFEST_TEXT) : null;
  return text == null ? null : { ok: true, status: 200, text: async () => text, json: async () => JSON.parse(text) };
}

/**
 * `src/utils/boundedText` by the plain request alone, for tests that script
 * every streaming transfer themselves (which pack, when it finishes) and
 * answer the manifest through `fetchWithRetry` or `fetch`. The bounded
 * transfer itself is `__tests__/downloadCap.test.ts`'s.
 *
 *   jest.mock('../src/utils/boundedText', () => require('../jest/signedManifest').mockBoundedTextByRequest());
 */
function mockBoundedTextByRequest() {
  return {
    fetchBoundedText: async (url, _max, timeoutMs) => {
      const res = await require('../src/utils/fetchWithRetry').fetchWithRetry(url, undefined, { maxAttempts: 2, timeoutMs });
      return res.ok ? res.text() : null;
    },
  };
}

module.exports = { TEST_KEYS, signatureText, mockManifestKeys, mockBoundedTextByRequest, ANY_SHA, answerSigned, MANIFEST_URL };

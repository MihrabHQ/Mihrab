/**
 * A pack is taken from our copy only as the file a SIGNED manifest names
 * (security review, Dec 2026; src/hadith/manifestKeys.ts).
 */
import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import ReactNativeBlobUtil from 'react-native-blob-util';

type Res = { ok: boolean; status: number; text?: () => Promise<string>; json?: () => Promise<unknown> };
const mockNet: { answer: (url: string) => Promise<Res> } = { answer: async () => ({ ok: false, status: 404 }) };
jest.mock('../src/utils/fetchWithRetry', () => ({ fetchWithRetry: jest.fn((url: string) => mockNet.answer(url)) }));
jest.mock('../src/quran/mushafDownload', () => ({ mkdirDeep: jest.fn(async () => undefined) }));
// Nothing to build a pack from when our copy is refused: the download then fails, visibly.
jest.mock('../src/hadith/origin', () => ({ buildFromOrigin: jest.fn(async () => null) }));

// The packs verify against the tests' key, until a test asks for the app's own.
let mockAppKeys = false;
jest.mock('../src/hadith/manifestKeys', () => {
  const actual = jest.requireActual('../src/hadith/manifestKeys');
  const { TEST_KEYS: keys } = require('../jest/signedManifest');
  return { ...actual, manifestSigned: (t: string, s: unknown) => actual.manifestSigned(t, s, mockAppKeys ? undefined : keys) };
});

const { HADITH_MANIFEST_KEYS, manifestSigned } = jest.requireActual('../src/hadith/manifestKeys') as typeof import('../src/hadith/manifestKeys');
import { _resetPacksForTests, downloadPack, fetchManifest, isPackReady } from '../src/hadith/packs';

const { TEST_KEYS, signatureText, MANIFEST_URL } = require('../jest/signedManifest') as {
  TEST_KEYS: Record<string, string>;
  signatureText: (text: string) => string;
  MANIFEST_URL: string;
};
const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

describe('the signature', () => {
  const text = read('__tests__/fixtures/hadithManifestSigned/manifest.json');
  const sig = JSON.parse(read('__tests__/fixtures/hadithManifestSigned/manifest.json.sig'));

  it('of the key the app carries verifies, over exactly the text it signed', () => {
    expect(sig.key).toBe('2026a');
    expect(manifestSigned(text, sig)).toBe(true);
    expect(manifestSigned(text.replace('"v":1', '"v":2'), sig)).toBe(false);
    expect(manifestSigned(`${text} `, sig)).toBe(false);
  });

  it('by a key the app does not carry is no signature, whatever it calls itself', () => {
    const foreign = JSON.parse(signatureText(text));
    expect(manifestSigned(text, foreign)).toBe(false);
    expect(manifestSigned(text, { ...foreign, key: '2026a' })).toBe(false);
    // …and the tests' own key verifies only where it is the key asked.
    expect(manifestSigned(text, foreign, TEST_KEYS)).toBe(true);
  });

  it.each([null, 3, 'x', {}, { v: 1, alg: 'ed25519', key: '2026a' }, { v: 1, alg: 'rsa', key: '2026a', sig: sig.sig },
    { v: 1, alg: 'ed25519', key: '2026a', sig: 'AAAA' }, { v: 1, alg: 'ed25519', key: 'toString', sig: sig.sig }, { v: 1, alg: 'ed25519', key: '2026a', sig: 7 }])(
    'is never taken from something malformed: %j',
    bad => {
      expect(() => manifestSigned(text, bad)).not.toThrow();
      expect(manifestSigned(text, bad)).toBe(false);
    },
  );

  it('has two keys, a spare beside the one in use, and only public halves in the repository', () => {
    expect(Object.keys(HADITH_MANIFEST_KEYS)).toEqual(['2026a', '2026b']);
    for (const key of Object.values(HADITH_MANIFEST_KEYS)) expect(Buffer.from(key, 'base64')).toHaveLength(32);
    const signer = read('scripts/hadith/sign-manifest.ts');
    expect(signer).toContain("'find-generic-password'");
    expect(signer).not.toMatch(/secretKey\s*=\s*['"]/);
    // Publishing signs, and uploads the signature after the manifest it is of.
    const upload = read('scripts/hadith/upload-packs.sh');
    expect(upload).toMatch(/sign-manifest\.ts" "\$STAGE\/manifest\.json" \|\| \{[^}]*exit 1/);
    expect(upload.indexOf('upload "$STAGE/manifest.json"\n')).toBeLessThan(upload.indexOf('upload "$STAGE/manifest.json.sig"'));
  });
});

describe('our copy', () => {
  const KEY = 'henc/starter/en';
  const URL = 'https://github.com/MihrabHQ/Mihrab/releases/download/data-hadith-v1/henc.starter.en.json';
  const pack = (h: string) => JSON.stringify({ pack: 'starter', lang: 'en', source: 'HadeethEnc.com', retrieved: '2026-11-25', entries: [{ id: '1', t: 't', h, c: ['1'] }] });
  const GOOD = pack('the hadith');
  const CHANGED = pack('the hadith, with a word changed');
  const manifestOf = (body: string) =>
    JSON.stringify({ v: 1, henc: { starter: { langs: { en: { bytes: body.length, sha256: sha(body) } } } }, books: {}, nawawi: null, categories: {} });
  const files = (jest.requireMock('react-native-blob-util') as { __files: Map<string, string> }).__files;

  /** Our copy: a manifest (signed or not), and the pack as a plain request gets it. */
  function publish(manifest: string, signature: string | null, served: string) {
    mockNet.answer = async url => {
      const text = url === MANIFEST_URL ? manifest : url === `${MANIFEST_URL}.sig` ? signature : url === URL ? served : null;
      return text == null ? { ok: false, status: 404 } : { ok: true, status: 200, text: async () => text, json: async () => JSON.parse(text) };
    };
  }

  beforeEach(() => {
    files.clear();
    _resetPacksForTests();
    mockAppKeys = false;
    // The transfer onto the disk is not to be had: the plain request is the way.
    (ReactNativeBlobUtil.config as unknown as jest.Mock).mockImplementation(() => ({
      fetch: () => {
        const task = Promise.reject(new Error('Download interrupted.')) as Promise<never> & Record<string, unknown>;
        task.progress = () => task;
        task.cancel = () => undefined;
        return task;
      },
    }));
  });

  it('gives the pack a signed manifest names', async () => {
    publish(manifestOf(GOOD), signatureText(manifestOf(GOOD)), GOOD);
    expect(await fetchManifest(true)).not.toBeNull();
    expect(await downloadPack(KEY)).toBe(true);
    expect(isPackReady(KEY)).toBe(true);
  });

  it('gives nothing that is not that file, well-formed as it may be', async () => {
    publish(manifestOf(GOOD), signatureText(manifestOf(GOOD)), CHANGED);
    await fetchManifest(true);
    expect(await downloadPack(KEY)).toBe(false);
    expect(isPackReady(KEY)).toBe(false);
  });

  it('is not believed when the manifest is not signed', async () => {
    publish(manifestOf(CHANGED), null, CHANGED);
    expect(await fetchManifest(true)).toBeNull();
    expect(await downloadPack(KEY)).toBe(false);
  });

  it('is not believed when the manifest was changed after it was signed', async () => {
    publish(manifestOf(CHANGED), signatureText(manifestOf(GOOD)), CHANGED);
    expect(await fetchManifest(true)).toBeNull();
    expect(await downloadPack(KEY)).toBe(false);
  });

  it('is not believed when the signature is another key\'s', async () => {
    mockAppKeys = true;
    publish(manifestOf(GOOD), signatureText(manifestOf(GOOD)), GOOD);
    expect(await fetchManifest(true)).toBeNull();
  });
});

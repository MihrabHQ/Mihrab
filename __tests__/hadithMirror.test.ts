/**
 * The Hadith packs are release assets, not files in the repository: the app
 * and scripts/hadith/upload-packs.sh must agree on the tag and on how a pack
 * key becomes an asset name, or every download quietly falls through to the
 * slow original sources.
 */
import fs from 'fs';
import path from 'path';

const fetched: string[] = [];

const mockPack = JSON.stringify({ pack: 'starter', lang: 'en', source: 'x', retrieved: '2026-11-25', entries: [{ id: '1', h: 'text' }] });
const mockStore = new Map<string, string>();

jest.mock('../src/utils/fetchWithRetry', () => ({
  fetchWithRetry: jest.fn(async (url: string) => {
    fetched.push(url);
    // The signed manifest and its signature, then the pack it names.
    const signed = require('../jest/signedManifest').answerSigned(url);
    if (signed) return signed;
    return { ok: true, status: 200, json: async () => JSON.parse(mockPack), text: async () => mockPack };
  }),
}));
jest.mock('../src/quran/mushafDownload', () => ({ mkdirDeep: jest.fn(async () => undefined) }));
jest.mock('../src/hadith/manifestKeys', () => require('../jest/signedManifest').mockManifestKeys());
// No transfer onto the disk here (`config` is absent): the plain request is the way.
jest.mock('react-native-blob-util', () => ({
  fs: {
    dirs: { DocumentDir: '/doc', CacheDir: '/cache' },
    writeFile: jest.fn(async (p: string, v: string) => void mockStore.set(p, v)),
    readFile: jest.fn(async (p: string) => mockStore.get(p)),
    hash: jest.fn(async () => require('../jest/signedManifest').ANY_SHA),
    exists: jest.fn(async (p: string) => mockStore.has(p)),
    unlink: jest.fn(async (p: string) => void mockStore.delete(p)),
    mv: jest.fn(async (from: string, to: string) => {
      mockStore.set(to, mockStore.get(from) as string);
      mockStore.delete(from);
    }),
    lstat: jest.fn(async () => []),
  },
}));

import { hadithAssetName, MIRROR_TAGS } from '../src/config/mirrors';
import { _resetPacksForTests, downloadPack } from '../src/hadith/packs';

const RELEASE = 'https://github.com/MihrabHQ/Mihrab/releases/download/data-hadith-v1';

describe('Hadith packs as release assets', () => {
  beforeEach(() => {
    fetched.length = 0;
    mockStore.clear();
    _resetPacksForTests();
  });

  it('names an asset by the key with its slashes as dots', () => {
    expect(hadithAssetName('henc/cat-1/sv')).toBe('henc.cat-1.sv.json');
    expect(hadithAssetName('books/bukhari')).toBe('books.bukhari.json');
    expect(hadithAssetName('nawawi/ar')).toBe('nawawi.ar.json');
  });

  it('asks the release first, and stops there when it answers', async () => {
    await expect(downloadPack('henc/starter/en')).resolves.toBe(true);
    // What our copy says the pack is (signed), then the pack; no source is asked.
    expect(fetched).toEqual([`${RELEASE}/manifest.json`, `${RELEASE}/manifest.json.sig`, `${RELEASE}/henc.starter.en.json`]);
  });

  it('publishes to the tag the app reads, flattening the same way', () => {
    const script = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'hadith', 'upload-packs.sh'), 'utf8');
    expect(script).toContain(`TAG="${MIRROR_TAGS.hadith}"`);
    expect(script).toContain("tr '/' '.'");
  });

  it('keeps the packs out of the repository', () => {
    const build = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'hadith', 'build-packs.js'), 'utf8');
    expect(build).toContain("path.join(ROOT, 'build', 'hadith', 'v1')");
    expect(fs.existsSync(path.join(__dirname, '..', 'data', 'hadith'))).toBe(false);
  });
});

/**
 * Mihrab Web carries the recitation model instead of offering a download
 * (desktop/scripts/build-web.js): the same files the app pins, from the same
 * release, laid out where the app keeps them with the marker a passed
 * download writes — so listening starts in a browser with nothing to fetch.
 */
import { MIRROR_TAGS } from '../src/config/mirrors';
import { RECITE_FILES, RECITE_MODEL_VERSION } from '../src/quran/recite/reciteSource';

jest.mock('../src/config/webApp', () => ({ IS_WEB_APP: true }));

const mockFiles = new Map<string, string>();
jest.mock('react-native-blob-util', () => ({
  __esModule: true,
  default: {
    fs: {
      dirs: { DocumentDir: '/mihrab/Documents' },
      readFile: async (p: string) => {
        if (!mockFiles.has(p)) throw new Error(`ENOENT ${p}`);
        return mockFiles.get(p);
      },
      stat: async (p: string) => {
        if (!mockFiles.has(p)) throw new Error(`ENOENT ${p}`);
        return { size: Number(mockFiles.get(p)) };
      },
    },
  },
}));

const { recitePins, reciteModel } = require('../desktop/scripts/build-web.js') as {
  recitePins: () => { version: number; tag: string; files: Array<{ name: string; bytes: number; sha256: string }> };
  reciteModel: (dest: string) => Promise<unknown>;
};

test("the site's pins are the app's pins", () => {
  const pins = recitePins();
  expect(pins.version).toBe(RECITE_MODEL_VERSION);
  expect(pins.tag).toBe(MIRROR_TAGS.recite);
  expect(pins.files).toEqual(RECITE_FILES.map(f => ({ name: f.name, bytes: f.bytes, sha256: f.sha256 })));
});

test('a file that is not the pinned one stops the build', async () => {
  const real = global.fetch;
  global.fetch = (async () => new Response(new Uint8Array([1, 2, 3]))) as typeof fetch;
  const dest = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'recite-'));
  try {
    await expect(reciteModel(dest)).rejects.toThrow(/not the file the app pins/);
  } finally {
    global.fetch = real;
  }
});

test('in a browser the preloaded model is found, not offered for download', async () => {
  const { hasReciteModel, _resetReciteStoreForTests } = require('../src/quran/recite/reciteStore');
  _resetReciteStoreForTests();
  const model = RECITE_FILES.find(f => f.name === 'model.int8.onnx')!;
  const dir = `/mihrab/Documents/quran/recite/v${RECITE_MODEL_VERSION}`;
  mockFiles.set(`${dir}/verified.json`, JSON.stringify({ sha256: model.sha256 }));
  mockFiles.set(`${dir}/model.int8.onnx`, String(model.bytes));
  expect(await hasReciteModel()).toBe(true);

  _resetReciteStoreForTests();
  mockFiles.clear();
  expect(await hasReciteModel()).toBe(false);
});

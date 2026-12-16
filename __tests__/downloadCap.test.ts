/**
 * A transfer whose size is known beforehand is held to it as it runs
 * (security review follow-up, Dec 2026; `src/utils/downloadCap.ts`).
 *
 * A signature or a pinned SHA-256 says whether what came is the file, and
 * says so only once it has all been received. Held here: the manifest and
 * its signature, a pinned file and a Library book are each stopped when
 * more arrives or is announced than they may be, and the transport that
 * would hold the same answer whole in memory is not then tried.
 */
import fs from 'fs';
import path from 'path';
import ReactNativeBlobUtil from 'react-native-blob-util';

const mockNet = { calls: 0, answer: async (_url: string): Promise<unknown> => ({ ok: false, status: 404 }) };
jest.mock('../src/utils/fetchWithRetry', () => ({
  fetchWithRetry: jest.fn((url: string) => {
    mockNet.calls++;
    return mockNet.answer(url);
  }),
}));
jest.mock('../src/quran/mushafDownload', () => ({ mkdirDeep: jest.fn(async () => undefined) }));
jest.mock('../src/hadith/manifestKeys', () => ({
  ...jest.requireActual('../src/hadith/manifestKeys'),
  manifestSigned: () => true,
}));

import { overCap } from '../src/utils/downloadCap';
import { downloadTo, TooLarge } from '../src/quran/pinnedDownload';
import { _resetPacksForTests, fetchManifest, MANIFEST_MAX_BYTES, MANIFEST_SIGNATURE_MAX_BYTES } from '../src/hadith/packs';
import { downloadLibraryPdf, libraryPdfStatus } from '../src/hadith/libraryPdf';

const files = (jest.requireMock('react-native-blob-util') as { __files: Map<string, unknown> }).__files;
const config = ReactNativeBlobUtil.config as unknown as jest.Mock;

type Task = Promise<{ info: () => { status: number } }> & { progress: jest.Mock; cancel: jest.Mock };

/** A streaming transfer that reports `events` (received, total) and then answers — or fails, once cancelled. */
function transfer(events: Array<[number | string, number | string]>, status = 200, onDone?: () => void): Task {
  let report: ((received: number | string, total: number | string) => void) | undefined;
  let cancelled = false;
  const task = new Promise((resolve, reject) => {
    setTimeout(() => {
      for (const [received, total] of events) {
        if (cancelled) break;
        report?.(received, total);
      }
      if (cancelled) reject(new Error('cancelled'));
      else {
        onDone?.();
        resolve({ info: () => ({ status }) });
      }
    }, 0);
  }) as Task;
  task.progress = jest.fn((_options: unknown, fn: typeof report) => {
    report = fn;
    return task;
  });
  task.cancel = jest.fn(() => {
    cancelled = true;
  });
  return task;
}

let ordinary: jest.Mock;
beforeEach(() => {
  files.clear();
  mockNet.calls = 0;
  mockNet.answer = async () => ({ ok: false, status: 404 });
  ordinary = jest.fn(async () => {
    throw new Error('the ordinary request must not be made');
  });
  (globalThis as { fetch: unknown }).fetch = ordinary;
  _resetPacksForTests();
});

describe('the question asked of a transfer', () => {
  it('is yes once more is held than may be, counting a part gone on from', () => {
    expect(overCap(100, 0, 100)).toBe(false);
    expect(overCap(101, 0, 100)).toBe(true);
    expect(overCap('101', '0', 100)).toBe(true);
    expect(overCap(40, 40, 100, 60)).toBe(false);
    expect(overCap(41, 40, 100, 60)).toBe(true);
  });

  it('is yes as soon as more is announced, and an unknown total decides nothing', () => {
    expect(overCap(0, 101, 100)).toBe(true);
    expect(overCap(0, 100, 100)).toBe(false);
    for (const unknown of [0, -1, '', undefined, 'x']) expect(overCap(10, unknown, 100)).toBe(false);
  });
});

describe('a pinned file', () => {
  it('is stopped when more arrives than its size, and the buffering transport is not tried', async () => {
    const task = transfer([[60, 0], [101, 0], [5000, 0]]);
    config.mockImplementation(() => ({ fetch: () => task }));
    await expect(downloadTo('https://example.test/f', '/mock/cache/f', undefined, 100)).rejects.toBeInstanceOf(TooLarge);
    expect(task.cancel).toHaveBeenCalledTimes(1);
    expect(ordinary).not.toHaveBeenCalled();
    expect(files.has('/mock/cache/f')).toBe(false);
  });

  it('is stopped at the first report when more is announced than its size', async () => {
    const task = transfer([[0, 101], [50, 101]]);
    config.mockImplementation(() => ({ fetch: () => task }));
    const error = await downloadTo('https://example.test/f', '/mock/cache/f', undefined, 100).catch(e => e);
    expect(error).toBeInstanceOf(TooLarge);
    // `fetchPinned` reads this word to call it a wrong file, not a network fault.
    expect(String(error.message)).toMatch(/bytes/);
    expect(ordinary).not.toHaveBeenCalled();
  });

  it('lands when it is its size, and is given its size by fetchPinned', async () => {
    const task = transfer([[50, 100], [100, 100]]);
    config.mockImplementation(() => ({ fetch: () => task }));
    await expect(downloadTo('https://example.test/f', '/mock/cache/f', undefined, 100)).resolves.toBeUndefined();
    expect(task.cancel).not.toHaveBeenCalled();
    const src = fs.readFileSync(path.join(__dirname, '..', 'src/quran/pinnedDownload.ts'), 'utf8');
    expect(src).toContain('await downloadTo(url, path, signal, file.bytes);');
  });
});

describe('the manifest and its signature', () => {
  const MANIFEST = '{"v":1,"packs":{}}';
  const landing = (over?: 'manifest' | 'signature') =>
    config.mockImplementation(({ path: tmp }: { path: string }) => ({
      fetch: (_method: string, url: string) => {
        const isSig = url.endsWith('.sig');
        const max = isSig ? MANIFEST_SIGNATURE_MAX_BYTES : MANIFEST_MAX_BYTES;
        if ((over === 'signature') === isSig && over) return transfer([[max + 1, 0]]);
        return transfer([[10, 10]], 200, () => files.set(tmp, isSig ? '{}' : MANIFEST));
      },
    }));

  it('come by the streaming transfer, are read from the disk, and leave nothing there', async () => {
    landing();
    expect(await fetchManifest(true)).toEqual(JSON.parse(MANIFEST));
    expect(mockNet.calls).toBe(0);
    expect([...files.keys()].filter(k => k.endsWith('.dl'))).toEqual([]);
  });

  it.each(['manifest', 'signature'] as const)('are no manifest when the %s is past its limit, and nothing else is tried', async which => {
    landing(which);
    expect(await fetchManifest(true)).toBeNull();
    expect(mockNet.calls).toBe(0);
    expect(ordinary).not.toHaveBeenCalled();
  });

  it('come by the plain request where the streaming transfer fails, and are refused there by what was announced or arrived', async () => {
    config.mockImplementation(() => ({ fetch: () => Promise.reject(new Error('no route')) }));
    const answer = (text: string, length?: number) => ({
      ok: true,
      status: 200,
      headers: { get: (h: string) => (h === 'content-length' && length != null ? String(length) : null) },
      text: async () => text,
    });
    mockNet.answer = async url => (url.endsWith('.sig') ? answer('{}') : answer(MANIFEST));
    expect(await fetchManifest(true)).toEqual(JSON.parse(MANIFEST));

    mockNet.answer = async url => (url.endsWith('.sig') ? answer('{}') : answer(MANIFEST, MANIFEST_MAX_BYTES + 1));
    expect(await fetchManifest(true)).toBeNull();

    mockNet.answer = async url => (url.endsWith('.sig') ? answer(' '.repeat(MANIFEST_SIGNATURE_MAX_BYTES + 1)) : answer(MANIFEST));
    expect(await fetchManifest(true)).toBeNull();
  });

  it('have limits far above what they are', () => {
    const real = fs.statSync(path.join(__dirname, 'fixtures/hadithManifestSigned/manifest.json')).size;
    expect(MANIFEST_MAX_BYTES).toBeGreaterThan(real * 4);
    expect(MANIFEST_SIGNATURE_MAX_BYTES).toBeGreaterThan(135 * 4);
  });
});

describe('a Library book', () => {
  const want = { bytes: 1000, sha256: 'a'.repeat(64), pages: 3 };

  it('is stopped when our copy brings more than the book, is not asked for again whole, and is not the book', async () => {
    const task = transfer([[400, 0], [1001, 0], [90_000, 0]]);
    config.mockImplementation(() => ({ fetch: () => task }));
    expect(await downloadLibraryPdf('no-such-book', want)).toBe(false);
    expect(task.cancel).toHaveBeenCalledTimes(1);
    expect(ordinary).not.toHaveBeenCalled();
    expect(libraryPdfStatus('no-such-book')).toEqual({ state: 'failed', why: 'file' });
    expect([...files.keys()].filter(k => k.includes('no-such-book'))).toEqual([]);
  });

  it('holds the publisher\'s own file to the same size', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src/hadith/libraryPdf.ts'), 'utf8');
    expect(src).toContain('fromPublisher(origin.url, other, job, want.bytes,');
    expect(src).toContain('overCap(received, total, want.bytes, from)');
  });
});

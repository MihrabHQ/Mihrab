/**
 * Getting a muṣḥaf onto a device, and off it again.
 *
 * The app ships no riwayah text (`src/quran/riwayahStore.ts`), so this
 * path — verify, write, cache, read back, erase — IS the feature. Two
 * things in it are easy to get quietly wrong and expensive to discover:
 *
 *   • a half-written install that reads as present. The store writes the
 *     provenance LAST for exactly this reason, and hydration treats a
 *     dataset without one as absent.
 *   • a stored preference that gets overwritten because the data has not
 *     been read off disk yet. That is why `coerceRiwayahId` exists next
 *     to `resolveRiwayah`, and it is the last test here.
 */
import * as BlobUtil from 'react-native-blob-util';
import { TOTAL_AYAHS } from '../src/quran/ayahIndex';
import { MUSHAF_PAGES } from '../src/quran/pages';
import {
  SURAHS,
  bundledSurahArabic,
  warmSurahCache,
} from '../src/quran/quran';
import { installRiwayahFromText } from '../src/quran/riwayahDownload';
import {
  _resetRiwayahDataCacheForTests,
  hydrateRiwayahData,
  loadRiwayahPages,
  loadRiwayahText,
  riwayahProvenance,
  uninstallRiwayah,
} from '../src/quran/riwayahData';
import { riwayahDir } from '../src/quran/riwayahStore';
import {
  availableRiwayat,
  coerceRiwayahId,
  resolveRiwayah,
  riwayahAvailable,
  riwayahChoiceExists,
} from '../src/quran/riwayat';

/*
 * The Qur'an corpus is read from disk now rather than compiled into the
 * bundle, so a synchronous walk over it has to be warmed first — which is
 * exactly what `installRiwayahFromText` does around its own verification.
 * These suites build fixtures from the same corpus, so they warm it too.
 */
beforeAll(async () => {
  await warmSurahCache();
});


const BASMALAH = /^بِسْمِ\s*ٱللَّهِ\s*ٱلرَّحْمَٰنِ\s*ٱلرَّحِيمِ\s*/;

const cmp = (
  a: { surah: number; ayah: number },
  b: { surah: number; ayah: number },
) => (a.surah !== b.surah ? a.surah - b.surah : a.ayah - b.ayah);

function pageMeta(surah: number, ayah: number) {
  for (const p of MUSHAF_PAGES) {
    const afterStart = cmp(p.start, { surah, ayah }) <= 0;
    const beforeEnd = p.end ? cmp(p.end, { surah, ayah }) > 0 : true;
    if (afterStart && beforeEnd) return { page: p.page, juz: p.juz };
  }
  return { page: 604, juz: 30 };
}

/**
 * A dataset built from the Qur'an the app already ships.
 *
 * It used to be placeholder Arabic, and `juzCheck.ts` now refuses that —
 * correctly, and it caught this file on the first run. A test fixture that
 * is fake scripture is the same mistake as a dataset that is, just with
 * nobody reading it; the fix is to test the install path with the real
 * text rather than to exempt tests from the check.
 */
function wholeQuran(): string {
  const out = [];
  for (let s = 1; s <= 114; s++) {
    const arabic = bundledSurahArabic(s) ?? [];
    for (let a = 1; a <= SURAHS[s - 1].ayahCount; a++) {
      let text = arabic[a - 1] ?? '';
      if (a === 1 && s !== 9 && s !== 1) text = text.replace(BASMALAH, '');
      const meta = pageMeta(s, a);
      out.push({
        verse_key: `${s}:${a}`,
        text,
        page_number: meta.page,
        juz_number: meta.juz,
      });
    }
  }
  return JSON.stringify(out);
}

/**
 * The mock filesystem behind react-native-blob-util (jest.setup.js).
 *
 * Reached through the namespace, not the default export: the mock hangs
 * `__files` beside `default`, so importing the default alone gets the
 * store's API and none of the trapdoor these tests need.
 */
const files = (
  BlobUtil as unknown as { __files: Map<string, string> }
).__files;

beforeEach(() => {
  files?.clear();
  _resetRiwayahDataCacheForTests();
});

describe('installing a muṣḥaf', () => {
  it('offers Hafs and nothing else until one arrives', async () => {
    await hydrateRiwayahData();
    expect(riwayahAvailable('warsh')).toBe(false);
    expect(riwayahChoiceExists()).toBe(false);
    expect(availableRiwayat().map(r => r.id)).toEqual(['hafs']);
  });

  it('verifies, stores and makes it drawable', async () => {
    const result = await installRiwayahFromText(
      'warsh',
      wholeQuran(),
      'https://example.test/warsh.json',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.provenance.ayahs).toBe(TOTAL_AYAHS);
    expect(result.provenance.pages).toBe(604);
    expect(result.provenance.from).toBe('https://example.test/warsh.json');

    expect(riwayahAvailable('warsh')).toBe(true);
    expect(riwayahChoiceExists()).toBe(true);
    expect(loadRiwayahPages('warsh')?.pages).toHaveLength(604);
    expect(loadRiwayahText('warsh')?.['2:255']).toBeTruthy();
  });

  it('writes files a fresh process can read back', async () => {
    await installRiwayahFromText('warsh', wholeQuran(), 'https://a.test/x');
    // Forget everything in memory — this is the next cold start.
    _resetRiwayahDataCacheForTests();
    expect(loadRiwayahPages('warsh')).toBeNull();
    await hydrateRiwayahData();
    expect(loadRiwayahPages('warsh')?.pages).toHaveLength(604);
    expect(riwayahProvenance('warsh')?.from).toBe('https://a.test/x');
  });

  it('treats an install with no provenance as absent', async () => {
    await installRiwayahFromText('warsh', wholeQuran(), 'https://a.test/x');
    // Exactly what an interrupted write leaves behind: the data, but no
    // record of where it came from. A muṣḥaf nobody can account for is
    // not one to draw.
    files.delete(`${riwayahDir('warsh')}/source.json`);
    _resetRiwayahDataCacheForTests();
    await hydrateRiwayahData();
    expect(riwayahAvailable('warsh')).toBe(false);
  });

  it('treats a pagination with no text as absent', async () => {
    await installRiwayahFromText('warsh', wholeQuran(), 'https://a.test/x');
    files.delete(`${riwayahDir('warsh')}/text.json`);
    _resetRiwayahDataCacheForTests();
    await hydrateRiwayahData();
    expect(riwayahAvailable('warsh')).toBe(false);
  });

  it('stores nothing at all when the file is not a Qur’an', async () => {
    const short = JSON.parse(wholeQuran()).slice(0, 100);
    const result = await installRiwayahFromText(
      'warsh',
      JSON.stringify(short),
      'https://a.test/x',
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.key).toBe('quran.riwayahNotAQuran');
    // The verifier's own words come through, because "it did not work" is
    // not something a reader can act on.
    expect(result.error.detail).toMatch(/expected 114 surahs, found 2/);
    expect(riwayahAvailable('warsh')).toBe(false);
    expect(files.size).toBe(0);
  });

  it('says so plainly when the file is not data at all', async () => {
    const result = await installRiwayahFromText('warsh', 'nonsense', 'x');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.key).toBe('quran.riwayahNotJson');
  });

  it('removes it completely', async () => {
    await installRiwayahFromText('warsh', wholeQuran(), 'https://a.test/x');
    await uninstallRiwayah('warsh');
    expect(riwayahAvailable('warsh')).toBe(false);
    expect(riwayahProvenance('warsh')).toBeNull();
    _resetRiwayahDataCacheForTests();
    await hydrateRiwayahData();
    expect(riwayahAvailable('warsh')).toBe(false);
  });
});

describe('a stored preference and what can be drawn', () => {
  it('keeps the choice when the data has not been read yet', () => {
    // The race this guards: the muṣḥaf is on disk, but hydration has not
    // finished. `resolveRiwayah` correctly says "draw Hafs for now";
    // `coerceRiwayahId` must NOT, because its answer is what gets written
    // back to storage, and writing Hafs here would revert the reader's
    // choice by a race they could never see.
    expect(resolveRiwayah('warsh')).toBe('hafs');
    expect(coerceRiwayahId('warsh')).toBe('warsh');
  });

  it('drops an id no version of the app knows', () => {
    expect(coerceRiwayahId('qaloon-typo')).toBe('hafs');
    expect(coerceRiwayahId(null)).toBe('hafs');
    expect(coerceRiwayahId(undefined)).toBe('hafs');
  });

  it('draws it once it is there', async () => {
    await installRiwayahFromText('warsh', wholeQuran(), 'https://a.test/x');
    expect(resolveRiwayah('warsh')).toBe('warsh');
  });
});

describe('the exact file this project publishes (security review, Dec 2026)', () => {
  const pins = require('../src/quran/riwayahPins') as typeof import('../src/quran/riwayahPins');
  const download = require('../src/quran/riwayahDownload') as typeof import('../src/quran/riwayahDownload');
  const realFetch = global.fetch;
  const realPin = pins.RIWAYAH_SHA512.warsh;
  afterEach(() => {
    global.fetch = realFetch;
    pins.RIWAYAH_SHA512.warsh = realPin;
  });
  /** The mirror answers `mirror`, every other address answers `direct`. */
  function serve(mirror: string, direct: string) {
    global.fetch = jest.fn(async (url: unknown) => {
      const body = String(url).includes('data-riwayah-v1') ? mirror : direct;
      return { ok: true, status: 200, headers: { get: () => null }, text: async () => body } as unknown as Response;
    }) as unknown as typeof fetch;
  }

  it('hashes as SHA-512 does', () => {
    // FIPS 180-2's "abc".
    expect(pins.sha512Hex('abc')).toBe(
      'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    );
  });

  it('has a digest for every riwayah that is a download from our copy', () => {
    for (const id of ['warsh', 'qalun', 'shubah', 'duri', 'susi', 'bazzi', 'qunbul'] as const) {
      expect(pins.RIWAYAH_SHA512[id]).toMatch(/^[0-9a-f]{128}$/);
    }
  });

  it('records a file that is not ours as not pinned, and installs it', async () => {
    const result = await installRiwayahFromText('warsh', wholeQuran(), 'a file');
    expect(result.ok && result.provenance.pinned).toBe(false);
  });

  it('records the file that is ours as pinned, wherever it came from', async () => {
    const ours = wholeQuran();
    pins.RIWAYAH_SHA512.warsh = pins.sha512Hex(ours);
    const result = await installRiwayahFromText('warsh', ours, 'a file');
    expect(result.ok && result.provenance.pinned).toBe(true);
    // One changed character is another file.
    const other = await installRiwayahFromText('warsh', ours.replace('"1:1"', '"1:1" '), 'a file');
    expect(other.ok && other.provenance.pinned).toBe(false);
  });

  it('refuses our own copy when it is not the file expected, and goes to the publisher', async () => {
    const ours = wholeQuran();
    const tampered = ours.replace('"1:1"', '"1:1" ');
    pins.RIWAYAH_SHA512.warsh = pins.sha512Hex(ours);
    serve(tampered, ours);
    const result = await download.installRiwayahMirrored('warsh', 'https://publisher.test/warsh.json');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.provenance.from).toBe('https://publisher.test/warsh.json');
    expect(result.provenance.pinned).toBe(true);
  });

  it('takes our own copy when it is the file expected', async () => {
    const ours = wholeQuran();
    pins.RIWAYAH_SHA512.warsh = pins.sha512Hex(ours);
    serve(ours, 'not reached');
    const result = await download.installRiwayahMirrored('warsh', 'https://publisher.test/warsh.json');
    expect(result.ok && result.provenance.from).toContain('data-riwayah-v1');
    expect(result.ok && result.provenance.pinned).toBe(true);
  });
});

describe('a link somebody pasted (security review, Dec 2026)', () => {
  const download = require('../src/quran/riwayahDownload') as typeof import('../src/quran/riwayahDownload');
  const RNBU = (BlobUtil as unknown as { default: { config: jest.Mock; fs: { stat: jest.Mock } } }).default;
  const realFetch = global.fetch;
  let cancelled = 0;
  /** The transfer onto the disk: what lands in the file, and what its progress reports. */
  function transfer(opts: { body?: string; status?: number; reports?: number[]; size?: number }) {
    cancelled = 0;
    RNBU.config.mockImplementation(({ path }: { path: string }) => ({
      fetch: () => {
        let onProgress: ((received: number, total: number) => void) | undefined;
        let stop!: (e: Error) => void;
        const task = new Promise<{ info: () => { status: number } }>((resolve, reject) => {
          stop = reject;
          setTimeout(() => {
            for (const r of opts.reports ?? []) onProgress?.(r, -1);
            if (opts.body != null) files.set(path, opts.body);
            resolve({ info: () => ({ status: opts.status ?? 200 }) });
          }, 0);
        }) as Promise<{ info: () => { status: number } }> & Record<string, unknown>;
        task.progress = (_o: unknown, cb: (received: number, total: number) => void) => {
          onProgress = cb;
          return task;
        };
        task.cancel = () => {
          cancelled++;
          stop(new Error('cancelled'));
        };
        return task;
      },
    }));
    if (opts.size != null) RNBU.fs.stat.mockResolvedValueOnce({ size: opts.size });
  }
  const paste = () => download.installRiwayahFromUrl('warsh', 'https://example.test/x.json', undefined, undefined, false, true);
  const leftovers = () => [...files.keys()].filter(k => k.includes('pasted-mushaf'));

  beforeEach(() => {
    // A pasted link never goes through `fetch`: on a phone that holds the whole response in memory.
    global.fetch = jest.fn(async () => {
      throw new Error('fetch must not be used for a pasted link');
    }) as unknown as typeof fetch;
  });
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('installs a muṣḥaf from it, and leaves no file behind', async () => {
    transfer({ body: wholeQuran() });
    const result = await paste();
    expect(result.ok).toBe(true);
    expect(result.ok && result.provenance.pinned).toBe(false);
    expect(leftovers()).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('stops the transfer when it passes the limit, and reads nothing of it', async () => {
    transfer({ body: 'x', reports: [1024, 49 * 1024 * 1024] });
    const result = await paste();
    expect(result).toMatchObject({ ok: false, error: { key: 'quran.riwayahTooLarge' } });
    expect(cancelled).toBe(1);
    expect(leftovers()).toEqual([]);
  });

  it('measures the file on disk, whatever the transfer reported', async () => {
    transfer({ body: 'x', size: 49 * 1024 * 1024 });
    expect(await paste()).toMatchObject({ ok: false, error: { key: 'quran.riwayahTooLarge' } });
    expect(leftovers()).toEqual([]);
  });

  it('says what the server said', async () => {
    transfer({ status: 404 });
    expect(await paste()).toMatchObject({ ok: false, error: { key: 'quran.riwayahServerSaidNo', params: { status: 404 } } });
  });

  it('still refuses what is not a Qur’an', async () => {
    transfer({ body: JSON.stringify([{ verse_key: '1:1', text: 'x', page_number: 1 }]) });
    expect(await paste()).toMatchObject({ ok: false, error: { key: 'quran.riwayahNotAQuran' } });
    expect(leftovers()).toEqual([]);
  });
});

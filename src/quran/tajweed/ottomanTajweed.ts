/**
 * Tajwīd spans for the Ottoman / Turkish Diyanet Ḥafṣ muṣḥaf.
 *
 * Projected from Mihrab's bundled Ḥafṣ tajwīd data (`assets/quran/tajweed/`)
 * onto `alperenugus/Kuran`'s `text_unicode` by
 * `scripts/mushaf/build_ottoman_tajweed.py`, hosted in `data-ottoman-v1` as
 * `tajweed-ottoman.json` and downloaded beside the Ottoman text and font so
 * it adds zero bytes to the app binary.
 *
 * Every word is guarded by its FNV-1a UTF-16 hash (`warshWordHash`) and drawn
 * through `warshAyahWords` + `joinColouredRuns`.
 */
import ReactNativeBlobUtil from 'react-native-blob-util';
import { mkdirDeep } from '../mushafDownload';
import { fetchPinned, pinnedFail, type PinnedFail } from '../pinnedDownload';
import { OTTOMAN_TAJWEED, ottomanTajweedUrl } from '../ottomanSource';
import { riwayahDir } from '../riwayahStore';
import type { RawSurah } from './warshTajweed';

type Bundle = {
  v: number;
  rules: string[];
  surahs: Record<string, RawSurah['ayahs']>;
};

let bundleCache: Bundle | null | undefined;
let loading: Promise<Bundle | null> | null = null;
const surahCache = new Map<number, RawSurah | null>();

export function ottomanTajweedPath(): string {
  return `${riwayahDir('ottoman')}/${OTTOMAN_TAJWEED.name}`;
}

async function readBundle(): Promise<Bundle | null> {
  try {
    const path = ottomanTajweedPath();
    if (!(await ReactNativeBlobUtil.fs.exists(path))) return null;
    const raw = await ReactNativeBlobUtil.fs.readFile(path, 'utf8');
    const data = JSON.parse(String(raw)) as Bundle;
    return data && data.v === 1 && Array.isArray(data.rules) && data.surahs
      ? data
      : null;
  } catch {
    return null;
  }
}

function loadBundle(): Promise<Bundle | null> {
  if (bundleCache !== undefined) return Promise.resolve(bundleCache);
  if (loading) return loading;
  loading = readBundle().then(b => {
    loading = null;
    bundleCache = b;
    return b;
  });
  return loading;
}

/** The surah's raw spans for Ottoman, or null when not yet downloaded. */
export async function loadOttomanSurah(surah: number): Promise<RawSurah | null> {
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return null;
  const hit = surahCache.get(surah);
  if (hit !== undefined) return hit;
  const bundle = await loadBundle();
  if (!bundle) return null;
  const ayahs = bundle.surahs[String(surah)];
  const out: RawSurah | null = Array.isArray(ayahs)
    ? { v: 1, rules: bundle.rules, ayahs }
    : null;
  surahCache.set(surah, out);
  return out;
}

/** Synchronous, for the render path: the surah if already loaded. */
export function ottomanSurahIfLoaded(surah: number): RawSurah | null | undefined {
  if (surahCache.has(surah)) return surahCache.get(surah);
  if (bundleCache) {
    const ayahs = bundleCache.surahs[String(surah)];
    const out: RawSurah | null = Array.isArray(ayahs)
      ? { v: 1, rules: bundleCache.rules, ayahs }
      : null;
    surahCache.set(surah, out);
    return out;
  }
  return bundleCache === null ? null : undefined;
}

/** Download and pin-check `tajweed-ottoman.json` into `riwayahDir('ottoman')`. */
export async function fetchOttomanTajweed(
  signal?: AbortSignal,
): Promise<{ ok: true } | PinnedFail> {
  const dest = ottomanTajweedPath();
  if (await ReactNativeBlobUtil.fs.exists(dest).catch(() => false)) {
    return { ok: true };
  }
  const part = `${riwayahDir('ottoman')}.tajweed.part`;
  const tmp = `${part}/${OTTOMAN_TAJWEED.name}`;
  try {
    await mkdirDeep(part);
    const got = await fetchPinned(
      OTTOMAN_TAJWEED,
      [{ url: ottomanTajweedUrl(), tries: 3 }],
      tmp,
      signal,
    );
    if ('ok' in got) return got;
    if (signal?.aborted) return pinnedFail('common.cancelled', 'Cancelled.');
    await mkdirDeep(riwayahDir('ottoman'));
    await ReactNativeBlobUtil.fs.unlink(dest).catch(() => undefined);
    await ReactNativeBlobUtil.fs.mv(tmp, dest);
    bundleCache = undefined;
    surahCache.clear();
    return { ok: true };
  } catch (e) {
    if (signal?.aborted) return pinnedFail('common.cancelled', 'Cancelled.');
    return pinnedFail('quran.riwayahCouldNotSave', 'Could not save it to this device.', String(e));
  } finally {
    await ReactNativeBlobUtil.fs.unlink(tmp).catch(() => undefined);
    await ReactNativeBlobUtil.fs.unlink(part).catch(() => undefined);
  }
}

export function _resetOttomanTajweedForTests(): void {
  bundleCache = undefined;
  loading = null;
  surahCache.clear();
}

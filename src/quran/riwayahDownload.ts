/**
 * Fetching a muṣḥaf the app is not allowed to ship.
 *
 * ── WHAT THIS IS AND IS NOT ───────────────────────────────────────────
 *
 * It is not the download manager — `quranDownloadManager` runs this as
 * its `riwayah` job (`downloadRiwayah` below), so the shade, the queue,
 * the resume and the one-at-a-time rule are the same as for every other
 * download. This module is the install itself.
 *
 * What it IS, and the reason it is its own module, is the boundary
 * between "bytes from the internet" and "scripture on a device". Nothing
 * crosses it without `verifyRiwayahDataset` — the same function the CLI
 * importer runs, so a file that would have been refused on a maintainer's
 * laptop is refused on the phone too. The failure a reader must never
 * have is a muṣḥaf that renders beautifully and is quietly wrong.
 *
 * ── AND WHERE IT COMES FROM ───────────────────────────────────────────
 *
 * KFGQPC's terms are permissive — a free digital copy, for software use,
 * worldwide — and since October 2026 Mihrab keeps its own copy of each
 * muṣḥaf as a release asset (`config/mirrors.ts`), byte for byte what the
 * publisher serves. The one-button download asks that copy first and the
 * publisher second, so a publisher moving its URL does not take the
 * feature with it. Either way the file crosses the verifier below before
 * a word of it is drawn, and the provenance records which host it came
 * from.
 */
import { Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { mirrorUrl, MIRROR_TAGS } from '../config/mirrors';
import { CONTENT_DEADLINES, fetchContentOnce, withDownloadDeadline, type DownloadOutcome } from './contentNetwork';
import type { MushafDownloadHandle, MushafDownloadProgress } from './mushafDownload';
import { MUSHAF_PAGES, MUSHAF_SURAHS } from './pages';
import { installRiwayahDataset, uninstallRiwayah } from './riwayahData';
import { verifyRiwayahDataset } from './riwayahImport';
import { isPinnedRiwayah } from './riwayahPins';
import { utf8Decode } from '../sync/secureRandom';
import { warmSurahCache, releaseSurahCache } from './quran';
import type { RiwayahProvenance } from './riwayahStore';
import { riwayahById, type RiwayahId } from './riwayat';
import { installIndopak } from './indopakDownload';
import { fetchRiwayahFont } from './riwayahFontDownload';

/**
 * The largest file worth reading into memory to check.
 *
 * The whole Qur'an as vocalised Arabic text with a page number per ayah
 * is a few megabytes; the word-by-word export is larger but still well
 * inside this. The cap is here so a wrong link — a video, an ISO, an
 * HTML error page that never ends — fails as a size error rather than as
 * an out-of-memory crash with no explanation.
 */
const MAX_BYTES = 48 * 1024 * 1024;

/**
 * Why an install did not happen, as something the UI can translate.
 *
 * A key and a fallback, not a sentence: this module has no `t()` and the
 * app speaks thirteen languages. `detail` carries the verifier's own
 * words — "expected 6236 ayahs, found 6235" — which stay in English on
 * purpose. They are diagnostics about a file, they are what someone would
 * paste into an issue, and inventing thirteen translations of every way a
 * dataset can be wrong would make them less useful, not more.
 */
export type RiwayahInstallError = {
  key: string;
  fallback: string;
  params?: Record<string, string | number>;
  detail?: string;
};

export type RiwayahInstallResult =
  | { ok: true; provenance: RiwayahProvenance }
  | { ok: false; error: RiwayahInstallError };

function fail(
  key: string,
  fallback: string,
  extra?: Omit<RiwayahInstallError, 'key' | 'fallback'>,
): RiwayahInstallResult {
  return { ok: false, error: { key, fallback, ...extra } };
}

/**
 * Install a riwayah from a URL the reader gave us.
 *
 * Every failure names something someone can act on. "Something went
 * wrong" would leave a reader with a link, a blank screen and no idea
 * whether the problem is the link, the network or the file.
 */
export async function installRiwayahFromUrl(
  id: RiwayahId,
  url: string,
  signal?: AbortSignal,
  /** One try for a mirror that has a fallback behind it; retries otherwise. */
  maxAttempts?: number,
  /** Our own copy: only the exact file we publish is taken from it. */
  mustBePinned = false,
  /** A link somebody pasted: fetched so that its size is held to the limit. */
  pasted = false,
): Promise<RiwayahInstallResult> {
  const trimmed = url.trim();
  if (!/^https:\/\//i.test(trimmed)) {
    // https only. This is scripture arriving over someone's café wifi; a
    // link that can be rewritten in transit is not one to accept.
    return fail('quran.riwayahNeedsHttps', 'The link must start with https://');
  }

  if (pasted) {
    const got = await pastedBody(trimmed, signal);
    if (!got.ok) return got.result;
    return finish(id, got.body, trimmed, mustBePinned);
  }

  let body: string;
  try {
    // A deadline of its own. The caller's signal only covers a reader who
    // presses cancel; a host that accepts the connection and then says
    // nothing left the sheet spinning until they thought to.
    const response = await fetchWithRetry(
      trimmed,
      { signal },
      { timeoutMs: CONTENT_DEADLINES.riwayah, maxAttempts },
    );
    if (!response.ok) {
      return fail(
        'quran.riwayahServerSaidNo',
        'The server answered {{status}}.',
        { params: { status: response.status } },
      );
    }
    const declared = Number(response.headers.get('content-length') ?? 0);
    if (declared > MAX_BYTES) {
      return fail(
        'quran.riwayahTooLarge',
        'That file is much larger than a muṣḥaf dataset. Check the link.',
      );
    }
    body = await response.text();
  } catch {
    // A timeout aborts too, so the error's name alone no longer says which
    // happened. The reader's own signal is the only thing that can tell
    // "I pressed cancel" from "that host went quiet" — and telling someone
    // they cancelled something they were waiting on is its own small lie.
    if (signal?.aborted) {
      return fail('common.cancelled', 'Cancelled.');
    }
    return fail(
      'quran.riwayahUnreachable',
      'Could not reach that link. Check the address and your connection.',
    );
  }

  if (body.length > MAX_BYTES) {
    return fail(
      'quran.riwayahTooLarge',
      'That file is much larger than a muṣḥaf dataset. Check the link.',
    );
  }
  return finish(id, body, trimmed, mustBePinned);
}

const TOO_LARGE: RiwayahInstallResult = fail(
  'quran.riwayahTooLarge',
  'That file is much larger than a muṣḥaf dataset. Check the link.',
);
const UNREACHABLE: RiwayahInstallResult = fail(
  'quran.riwayahUnreachable',
  'Could not reach that link. Check the address and your connection.',
);

/**
 * The text behind a link somebody pasted, never more than `MAX_BYTES` of it
 * in memory.
 *
 * ── WHY NOT `response.text()` ─────────────────────────────────────────
 *
 * The app's own addresses answer with files it knows the size of. A pasted
 * link answers with whatever its server likes, and on a phone `fetch` hands
 * over a response only once ALL of it is in memory: the size check after
 * it came too late to stop a link to something enormous from exhausting the
 * app (security review, December 2026). So:
 *
 *  - on a phone and in the desktop app the response goes to a FILE, the
 *    transfer is stopped when it passes the limit, the file is measured
 *    before a byte of it is read, and it is deleted either way;
 *  - in a browser, which has no file to send it to but can read a response
 *    as it arrives, the body is read piece by piece and dropped past the
 *    limit.
 *
 * Both are under the same deadline as before, through to the last byte.
 */
async function pastedBody(
  url: string,
  signal?: AbortSignal,
): Promise<{ ok: true; body: string } | { ok: false; result: RiwayahInstallResult }> {
  const no = (result: RiwayahInstallResult) => ({ ok: false as const, result });
  const cancelled = () => no(fail('common.cancelled', 'Cancelled.'));
  if (signal?.aborted) return cancelled();

  if (Platform.OS === 'web') {
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort);
    const deadline = setTimeout(onAbort, CONTENT_DEADLINES.riwayah);
    try {
      // The timer above stays armed through the body; this one covers the wait for the headers.
      const response = await fetchContentOnce(url, { signal: controller.signal }, CONTENT_DEADLINES.riwayah);
      if (!response.ok) {
        return no(fail('quran.riwayahServerSaidNo', 'The server answered {{status}}.', { params: { status: response.status } }));
      }
      // React Native’s types leave the body out: a phone has none to stream, a browser has.
      const body = (response as { body?: { getReader(): { read(): Promise<{ done: true; value?: undefined } | { done: false; value: Uint8Array }>; cancel(): Promise<void> } } | null }).body;
      const reader = body?.getReader();
      if (!reader) return no(UNREACHABLE);
      const pieces: Uint8Array[] = [];
      let bytes = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > MAX_BYTES) {
          controller.abort();
          return no(TOO_LARGE);
        }
        pieces.push(value);
      }
      const whole = new Uint8Array(bytes);
      let at = 0;
      for (const piece of pieces) {
        whole.set(piece, at);
        at += piece.length;
      }
      // The app's own decoder: the same on every engine (`hermesGlobals.test.ts`).
      return { ok: true, body: utf8Decode(whole) };
    } catch {
      return signal?.aborted ? cancelled() : no(UNREACHABLE);
    } finally {
      clearTimeout(deadline);
      signal?.removeEventListener('abort', onAbort);
    }
  }

  const path = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/pasted-mushaf-${Date.now()}.json`;
  let tooLarge = false;
  let task: ReturnType<ReturnType<typeof ReactNativeBlobUtil.config>['fetch']> | null = null;
  const stop = () => {
    try {
      task?.cancel(() => undefined);
    } catch {
      // Already settled.
    }
  };
  signal?.addEventListener('abort', stop);
  try {
    const landed = withDownloadDeadline(
      (task = ReactNativeBlobUtil.config({ path, overwrite: true }).fetch('GET', url)),
      CONTENT_DEADLINES.riwayah,
      url,
    );
    task.progress?.({ interval: 250 }, received => {
      if (Number(received) > MAX_BYTES) {
        tooLarge = true;
        stop();
      }
    });
    const res = await landed;
    const status = res.info().status;
    if (status !== 200) {
      return no(fail('quran.riwayahServerSaidNo', 'The server answered {{status}}.', { params: { status } }));
    }
    // Measured on the disk, whatever the transfer said of itself.
    const stat = await ReactNativeBlobUtil.fs.stat(path);
    if (!(Number(stat.size) <= MAX_BYTES)) return no(TOO_LARGE);
    return { ok: true, body: String(await ReactNativeBlobUtil.fs.readFile(path, 'utf8')) };
  } catch {
    if (tooLarge) return no(TOO_LARGE);
    return signal?.aborted ? cancelled() : no(UNREACHABLE);
  } finally {
    signal?.removeEventListener('abort', stop);
    await ReactNativeBlobUtil.fs.unlink(path).catch(() => undefined);
  }
}

/**
 * The one-button download: this repository's own copy first (see
 * `config/mirrors`), the publisher's link only when the copy cannot be had
 * or does not verify. What the reader sees on failure is the publisher's
 * answer — the last thing tried.
 */
export async function installRiwayahMirrored(
  id: RiwayahId,
  direct: string,
  signal?: AbortSignal,
): Promise<RiwayahInstallResult> {
  const mirrored = await installRiwayahFromUrl(
    id,
    mirrorUrl(MIRROR_TAGS.riwayah, `${id}.json`),
    signal,
    1,
    true,
  );
  if (mirrored.ok || signal?.aborted) return mirrored;
  return installRiwayahFromUrl(id, direct, signal);
}

/**
 * The same install as a download-manager job (`kind: 'riwayah'`).
 *
 * A muṣḥaf is one file, so its progress is 0 of 1 until it is installed —
 * but it is a download like the others: it belongs in the shade, it must
 * outlive the screen that started it, and it must not run beside a
 * reciter's gigabyte on the same pipe. `url` is a link the reader pasted;
 * without one it is the one-button download, mirror first.
 *
 * Endings, in the manager's words: installed is `complete`; a host that
 * could not be reached is `interrupted` (come back to it); anything else —
 * a file that would not verify, a server that said no — is a failure with
 * the reason carried in `error`.
 */
export function downloadRiwayah(
  id: RiwayahId,
  source: { direct?: string; url?: string },
  onProgress?: (p: MushafDownloadProgress) => void,
): MushafDownloadHandle {
  const controller = new AbortController();
  const promise = (async (): Promise<DownloadOutcome> => {
    // IndoPak is two pinned files rather than one export, and its own
    // module fetches them (`indopakDownload`); progress counts the files.
    // A Quranpedia muṣḥaf with a face of its own is two files as well —
    // the text, then the face — but the face is optional (`riwayahFonts`),
    // so a download whose text installed is complete whatever became of
    // the font; the face is tried again at the next launch.
    const definition = riwayahById(id);
    const twoFiles = definition.render === 'unicode-lines';
    const total = twoFiles || definition.font ? 2 : 1;
    onProgress?.({ done: 0, total, failed: 0 });
    const result = twoFiles
      ? await installIndopak(controller.signal, step => {
          if (step === 'font') onProgress?.({ done: 1, total, failed: 0 });
        })
      : source.url
        ? await installRiwayahFromUrl(id, source.url, controller.signal, undefined, false, true)
        : source.direct
          ? await installRiwayahMirrored(id, source.direct, controller.signal)
          : fail('quran.riwayahUnreachable', 'Could not reach that link. Check the address and your connection.');
    if (result.ok) {
      if (definition.font) {
        if (controller.signal.aborted) {
          if (definition.fontDownloaded) await uninstallRiwayah(id).catch(() => undefined);
          onProgress?.({ done: 1, total, failed: 0 });
          return { complete: false, interrupted: false };
        }
        onProgress?.({ done: 1, total, failed: 0 });
        const fontResult = await fetchRiwayahFont(id, controller.signal);
        if (definition.fontDownloaded && !fontResult.ok) {
          await uninstallRiwayah(id).catch(() => undefined);
          onProgress?.({ done: 1, total, failed: 1 });
          if (controller.signal.aborted) return { complete: false, interrupted: false };
          return {
            complete: false,
            interrupted: fontResult.error.key === 'quran.riwayahUnreachable',
            error: fontResult.error,
          };
        }
      }
      onProgress?.({ done: total, total, failed: 0 });
      return { complete: true, interrupted: false };
    }
    onProgress?.({ done: 0, total, failed: 1 });
    if (controller.signal.aborted) return { complete: false, interrupted: false };
    return {
      complete: false,
      // Unreachable, or a server error (5xx): the network's problem, not the
      // file's — worth coming back to. A 4xx or a bad file is not.
      interrupted:
        result.error.key === 'quran.riwayahUnreachable' ||
        (result.error.key === 'quran.riwayahServerSaidNo' &&
          Number(result.error.params?.status) >= 500),
      error: result.error,
    };
  })();
  return { promise, cancel: () => controller.abort() };
}

/**
 * Install from text the reader already has — a file they opened, a paste.
 *
 * Same verification, different transport, and deliberately the same
 * `finish` rather than a second copy of the checking that agrees today.
 */
export async function installRiwayahFromText(
  id: RiwayahId,
  contents: string,
  from: string,
): Promise<RiwayahInstallResult> {
  const result = await finish(id, contents, from);
  // The text came from the reader; the face is ours to fetch, and it is
  // not worth holding their file up for — the page redraws when it lands.
  const def = riwayahById(id);
  if (result.ok && def.font) {
    if (def.fontDownloaded) {
      const fontResult = await fetchRiwayahFont(id);
      if (!fontResult.ok) {
        await uninstallRiwayah(id).catch(() => undefined);
        return fontResult;
      }
    } else {
      void fetchRiwayahFont(id).catch(() => undefined);
    }
  }
  return result;
}

/** Parse, verify, store. The only way a muṣḥaf reaches the device. */
async function finish(
  id: RiwayahId,
  body: string,
  from: string,
  mustBePinned = false,
): Promise<RiwayahInstallResult> {
  // The exact file this project publishes, or not (`riwayahPins.ts`).
  const pinned = isPinnedRiwayah(id, body);
  if (mustBePinned && !pinned) {
    return fail(
      'quran.riwayahNotAQuran',
      'That file is not a complete Qur’an, so it was not installed.',
      { detail: 'our copy did not answer with the file this app expects' },
    );
  }
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    // Overwhelmingly the commonest wrong link: the resource PAGE rather
    // than the export. Say so, because "invalid JSON" tells a reader
    // nothing about what to do next.
    return body.trimStart().startsWith('<')
      ? fail(
          'quran.riwayahGotAPage',
          'That link returned a web page, not a data file. Use the download link for the JSON export.',
        )
      : fail('quran.riwayahNotJson', 'That file is not a data file.');
  }

  // The corpus this is checked against is read from disk now, and
  // `verifyRiwayahDataset` is synchronous all the way down — it walks
  // every ayah of the downloaded muṣḥaf against ours inside loops that
  // cannot await. Warmed here, where we can, and released below: an
  // import is the one moment the whole corpus is genuinely needed, and
  // it is already several hundred megabytes into a download by this
  // point. Without this the check would find nothing to compare against
  // and skip every surah — which each caller treats as "this build
  // cannot judge it", so a broken file would install quietly.
  await warmSurahCache();
  let verified: ReturnType<typeof verifyRiwayahDataset>;
  try {
    verified = verifyRiwayahDataset(raw, MUSHAF_SURAHS, MUSHAF_PAGES);
  } finally {
    releaseSurahCache();
  }
  if (!verified.ok) {
    return fail(
      'quran.riwayahNotAQuran',
      'That file is not a complete Qur’an, so it was not installed.',
      { detail: verified.error },
    );
  }
  // Shape alone is not enough to become scripture on someone's device.
  // `verifyRiwayahDataset` will report a well-formed file it could not
  // read the content of — a build with no reference text of its own — and
  // that is a refusal here rather than an install, because a muṣḥaf that
  // renders beautifully and is quietly wrong is the one failure a reader
  // must never have.
  if (!verified.checked) {
    return fail(
      'quran.riwayahNotAQuran',
      'That file is not a complete Qur’an, so it was not installed.',
      { detail: 'this build has no reference text to check it against' },
    );
  }

  try {
    const provenance = await installRiwayahDataset(id, verified.dataset, from, { pinned });
    return { ok: true, provenance };
  } catch (e) {
    return fail(
      'quran.riwayahCouldNotSave',
      'Could not save it to this device.',
      { detail: String(e) },
    );
  }
}

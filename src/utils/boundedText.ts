/**
 * A small text file from a fixed address, of which no more than `max`
 * bytes are taken (security review follow-up, Dec 2026).
 *
 * For what is fetched often and checked only once it is here — the Hadith
 * manifest and its signature, asked for on every update check. Onto the
 * disk by the streaming transfer, stopped as soon as it holds or announces
 * more (`overCap`), and read only once it is known to fit. Null when it is
 * not there or is too large — and when it is too large nothing else is
 * tried.
 *
 * Where the streaming transfer itself cannot be had (an emulator's NAT,
 * some proxies: the audio, the fonts and the packs learned this first) it
 * comes by a plain request, as it always did. That transport holds the
 * whole answer before the app sees any of it, so there the limit can only
 * refuse what was announced or what arrived: it is the fallback, not the
 * path a wrong server is met on.
 */
import ReactNativeBlobUtil from 'react-native-blob-util';
import { overCap } from './downloadCap';
import { fetchWithRetry } from './fetchWithRetry';

let seq = 0;

/** A string's size as UTF-8, without building the bytes. */
function utf8Bytes(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

export async function fetchBoundedText(url: string, max: number, timeoutMs: number): Promise<string | null> {
  const tmp = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/bounded-${Date.now().toString(36)}-${++seq}.dl`;
  let over = false;
  try {
    const task = ReactNativeBlobUtil.config({ path: tmp, overwrite: true, timeout: timeoutMs }).fetch('GET', url);
    task.progress?.({ interval: 100 }, (received, total) => {
      if (over || !overCap(received, total, max)) return;
      over = true;
      void task.cancel?.();
    });
    const res = await task;
    if (over) return null;
    const status = res.info().status;
    if (status === 200) {
      const size = Number((await ReactNativeBlobUtil.fs.stat(tmp)).size);
      if (!Number.isFinite(size)) throw new Error('nothing landed');
      if (size > max) return null;
      return String(await ReactNativeBlobUtil.fs.readFile(tmp, 'utf8'));
    }
    // Answered, and not with the file: there is none to ask for again.
    if (status >= 400 && status < 500) return null;
  } catch {
    if (over) return null;
    // The transfer failed, not the file: the plain request gets its try.
  } finally {
    await ReactNativeBlobUtil.fs.unlink(tmp).catch(() => undefined);
  }
  const res = await fetchWithRetry(url, undefined, { maxAttempts: 2, timeoutMs });
  if (!res.ok) return null;
  if (Number(res.headers?.get?.('content-length')) > max) return null;
  const text = await res.text();
  return utf8Bytes(text) > max ? null : text;
}

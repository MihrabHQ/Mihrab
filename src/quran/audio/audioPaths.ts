/**
 * Where a reciter's files are kept and how they are named, and whether a file is sound at all.
 */
import ReactNativeBlobUtil from 'react-native-blob-util';
import { ayahAudioFileName } from './reciters';
import { quiet } from '../../utils/quiet';

export function audioDir(reciterId: string): string {
  return `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/quran/audio/${reciterId}`;
}

export function timingsDir(): string {
  return `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/quran/timings`;
}

export function timingsFilePath(reciterId: string): string {
  return `${timingsDir()}/${reciterId}.json`;
}

export function ayahAudioFilePath(
  reciterId: string,
  surah: number,
  ayah: number,
): string {
  return `${audioDir(reciterId)}/${ayahAudioFileName(surah, ayah)}`;
}

/**
 * A whole-surah recitation keeps each surah in one file, `SSS.mp3` — never
 * to be mistaken for an ayah's `SSSAAA.mp3` (`parseAyahFileName`).
 */
export function surahAudioFilePath(reciterId: string, surah: number): string {
  return `${audioDir(reciterId)}/${String(surah).padStart(3, '0')}.mp3`;
}

/** `007.mp3` back into a surah, or null. */
export function parseSurahFileName(name: string): number | null {
  const m = /^(\d{3})\.mp3$/.exec(name);
  if (!m) return null;
  const surah = Number(m[1]);
  return surah >= 1 && surah <= 114 ? surah : null;
}

export async function fileValid(path: string, minBytes = 1000): Promise<boolean> {
  try {
    if (!(await ReactNativeBlobUtil.fs.exists(path))) return false;
    const stat = await ReactNativeBlobUtil.fs.stat(path);
    return Number(stat.size) > minBytes;
  } catch (quietError) {
    quiet('quran/audio/audioStore', quietError);
    return false;
  }
}

/** Smallest believable MP3 — anything under this is a bad download. */
export const MIN_AUDIO_BYTES = 1000;

const B64 =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * The first `count` bytes of a base64 string, decoded.
 *
 * Only the prefix, because that is all anybody here wants and a whole
 * decode of forty kilobytes to look at four bytes is a waste on a phone.
 */
export function base64Prefix(b64: string, count: number): number[] {
  const out: number[] = [];
  const chars = b64.replace(/[^A-Za-z0-9+/]/g, '');
  for (let i = 0; i + 1 < chars.length && out.length < count; i += 4) {
    const six = (k: number) => B64.indexOf(chars[i + k] ?? 'A');
    const a = six(0), b = six(1), c = six(2), d = six(3);
    if (a < 0 || b < 0) break;
    out.push(((a << 2) | (b >> 4)) & 0xff);
    if (out.length < count && c >= 0) {
      out.push(((b << 4) | (c >> 2)) & 0xff);
    }
    if (out.length < count && d >= 0) {
      out.push(((c << 6) | d) & 0xff);
    }
  }
  return out.slice(0, count);
}

/**
 * Is this actually an MP3?
 *
 * ── WHY A SIZE CHECK IS NOT ENOUGH ────────────────────────────────────
 *
 * The downloader accepted anything over a kilobyte that arrived with a
 * 200. A captive portal — hotel wifi, a train, a corporate proxy — answers
 * every request with 200 and a login page, and a login page is several
 * kilobytes of HTML. That file lands in the audio folder under an ayah's
 * name, passes every check this store had, counts as downloaded, and is
 * silent when it is played. Offline, weeks later, with no way to tell it
 * from a real one.
 *
 * Which is one of the shapes #30 describes: "downloaded audio will not
 * play offline". Two bytes of the file say whether it is audio at all.
 *
 * An MP3 begins with an ID3 tag or an MPEG frame sync — eleven set bits.
 * HTML begins with `<`, JSON with `{`, and neither survives this.
 */
export function looksLikeMp3(head: readonly number[]): boolean {
  if (head.length >= 3 && head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) {
    return true; // "ID3"
  }
  return head.length >= 2 && head[0] === 0xff && ((head[1] ?? 0) & 0xe0) === 0xe0;
}

/**
 * `007001.mp3` back into an ayah. Null for anything that is not one —
 * `.part` files, a stray timings file, whatever a file manager left.
 */
export function parseAyahFileName(
  name: string,
): { surah: number; ayah: number } | null {
  const m = /^(\d{3})(\d{3})\.mp3$/.exec(name);
  if (!m) return null;
  const surah = Number(m[1]);
  const ayah = Number(m[2]);
  if (surah < 1 || surah > 114 || ayah < 1) return null;
  return { surah, ayah };
}

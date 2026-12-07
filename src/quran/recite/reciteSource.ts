/**
 * The recitation model, pinned (docs/quran-recite-build.md §3.6).
 *
 * Mihrab's own model (mihrab-recite v1, step 25,301, fine-tuned from
 * quran-asr-tiny, MIT): released by this repository only, at the mirror tag
 * `data-recite-v1` (config/mirrors.ts). Every byte is checked against the
 * size and SHA-256 recorded here before it is kept; the app never trusts a
 * downloaded manifest for these. A new model is a new pin and a new tag.
 */
import { mirrorUrl, MIRROR_TAGS } from '../../config/mirrors';
import type { PinnedFile } from '../pinnedDownload';

export const RECITE_MODEL_ID = 'mihrab-recite';
export const RECITE_MODEL_VERSION = 1;
export const RECITE_MODEL_STEP = 25301;

export const RECITE_FILES: readonly PinnedFile[] = [
  {
    name: 'recite-model.json',
    bytes: 968,
    sha256: '5f17aacfc2d091d94237d9467f864d5b4433754b88cd9be2c69d1bd756281c23',
  },
  {
    name: 'tokens.txt',
    bytes: 180,
    sha256: '75b53814499cee84a07c7b7a318524d30bcaf84273c0f8b28a04176023e8c74f',
  },
  {
    name: 'NOTICE',
    bytes: 388,
    sha256: '5292c074c89cc712a46807992664db1ccb7e327233a770052d3c10b94c6466d5',
  },
  {
    name: 'model.int8.onnx',
    bytes: 18850806,
    sha256: 'd59e3ac11d0aaa44f0b385f2e498b9d58a5f4d690b76e9e778ab2a1b07ab4774',
  },
];

export const RECITE_DOWNLOAD_BYTES = RECITE_FILES.reduce((n, f) => n + f.bytes, 0);

export function reciteMirrorUrl(f: PinnedFile): string {
  return mirrorUrl(MIRROR_TAGS.recite, f.name);
}

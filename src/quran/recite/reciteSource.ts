/**
 * The recitation model, pinned (docs/quran-recite-build.md §3.6).
 *
 * Mihrab's own model (mihrab-recite v2, step 169,604 — the training run's
 * last — fine-tuned from
 * quran-asr-tiny, MIT): released by this repository only, at the mirror tag
 * `data-recite-v2` (config/mirrors.ts; v1 was step 25,301). Every byte is checked against the
 * size and SHA-256 recorded here before it is kept; the app never trusts a
 * downloaded manifest for these. A new model is a new pin and a new tag.
 */
import { mirrorUrl, MIRROR_TAGS } from '../../config/mirrors';
import type { PinnedFile } from '../pinnedDownload';

export const RECITE_MODEL_ID = 'mihrab-recite';
export const RECITE_MODEL_VERSION = 2;
export const RECITE_MODEL_STEP = 169604;

export const RECITE_FILES: readonly PinnedFile[] = [
  {
    name: 'recite-model.json',
    bytes: 971,
    sha256: '541272b740fa639a89773611e9fbbbd6a8a21128a2bb019666e423f3196d05f3',
  },
  {
    name: 'tokens.txt',
    bytes: 180,
    sha256: '75b53814499cee84a07c7b7a318524d30bcaf84273c0f8b28a04176023e8c74f',
  },
  {
    name: 'NOTICE',
    bytes: 389,
    sha256: 'f57e1e03ce00211e878d9e15c911c1f3c1d1381f4628bfa61b7c4313bb028827',
  },
  {
    name: 'model.int8.onnx',
    bytes: 18850806,
    sha256: '6b7b133955f85ac2d8bc203dda831fe9e201c05fb72c0daec1b2a86a1c46ef39',
  },
];

export const RECITE_DOWNLOAD_BYTES = RECITE_FILES.reduce((n, f) => n + f.bytes, 0);

export function reciteMirrorUrl(f: PinnedFile): string {
  return mirrorUrl(MIRROR_TAGS.recite, f.name);
}

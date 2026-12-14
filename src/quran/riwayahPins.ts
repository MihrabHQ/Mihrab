/**
 * The muṣḥaf files this project publishes, by their digests.
 *
 * ── WHY, WHEN EVERY FILE IS ALREADY CHECKED ───────────────────────────
 *
 * `verifyRiwayahDataset` reads a file ayah by ayah against the Ḥafṣ text
 * the app ships, and it has to allow for what a riwayah legitimately
 * spells and divides differently: an ayah passes when most of its letters
 * are the expected ones. That refuses a file that is not the Qur'an. It
 * cannot refuse one that is the Qur'an with a word changed — nothing
 * short of knowing the exact file can (security review, December 2026).
 *
 * These are the exact files: the assets of the `data-riwayah-v1` release
 * (`config/mirrors.ts`), which are published once and not edited. A
 * download or an import whose bytes are one of them is that muṣḥaf, and
 * is recorded as `pinned`. Anything else that passes the content check is
 * still installed — a reader may have a newer export from the publisher,
 * and our copy may be out of reach — but it is recorded as not pinned and
 * Downloads says so. What comes from our own copy and does NOT match is
 * refused outright: that address serves these files or something is wrong.
 *
 * SHA-512, of the file's bytes: TweetNaCl's `hash`, which the app already
 * carries and which runs the same in Hermes and a browser. To add a file:
 *
 *   node -e "console.log(Buffer.from(require('tweetnacl').hash(require('fs').readFileSync(process.argv[1]))).toString('hex'))" <file>
 */
import nacl from 'tweetnacl';
import { utf8Encode } from '../sync/secureRandom';
import type { RiwayahId } from './riwayat';

export const RIWAYAH_SHA512: Partial<Record<RiwayahId, string>> = {
  warsh: 'a31ef801826aef99169b383e5aad7bf38bc2d11927eb22e6475564654b9e277434d5181bdbcde7df1f64b4decc8f83791669ab5e9f64de6ba6cdb22e74cef930',
  qalun: 'c133ffed0661f5d5aad065ac8a5efc891fbb0253a736d694668ea67d2728338ee72dc19a391aae59af722eeb33f5d56a3a63632ddc8b22b063aa184851f1f29c',
  shubah: 'cd9bf1a27e466a7207ed6c390ef8ad934221296a818fd70a90f34e688b98040f21064677e711fc303c6c0f9301cd922fe5f7fb11386f2d8ccfcf848627b31f10',
  duri: '04532efcbd2c1f311b1bd3db50089649e7447ba87bf5b311d53c8f3f7793aa2bf2a4f80c25a663826480233fe0a1639dc581bf3816554baaec60fb14c5c7da94',
  susi: '66e576d4eb10750864e9c29b034e3be64715fbd2ce3aa4ed55d0a47a3d295c394509c597353738e0441431f5a16495c17a0d65f8d254deb755da164fefbb66e8',
  bazzi: '84d21f557fdd00e8791f1d499ba9b1a69a7103643af115e7150d53b53d2de53c6804e822e191773e812836fc40cee7e435120af818ba790b8c8c4bdef21966fa',
  qunbul: '436d5b9d434871e1d7336787ece5c497e1bad9093759e2504162dfd65992e6e1e29badddc5843f0c9fefbe1e989b35a11f1b7e24bd727f488f383b0ab48eeaf9',
};

const HEX = '0123456789abcdef';

/** SHA-512 of a file's text as UTF-8, in lower-case hex. */
export function sha512Hex(text: string): string {
  const digest = nacl.hash(utf8Encode(text));
  let out = '';
  for (let i = 0; i < digest.length; i++) out += HEX[digest[i] >> 4] + HEX[digest[i] & 15];
  return out;
}

/** Is this text exactly the file this project publishes for `id`? */
export function isPinnedRiwayah(id: RiwayahId, text: string): boolean {
  const pin = RIWAYAH_SHA512[id];
  return pin != null && sha512Hex(text) === pin;
}

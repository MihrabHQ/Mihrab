#!/usr/bin/env node
/**
 * Sign the Hadith manifest: writes <manifest>.sig beside it.
 *
 *   node scripts/hadith/sign-manifest.ts [path/to/manifest.json] [--key 2026a]
 *
 * The app takes a pack from our copy only as the file a SIGNED manifest
 * names (src/hadith/manifestKeys.ts says why). The private key is not in
 * the repository: it is in the macOS Keychain of the machine that
 * publishes, as a generic password —
 *
 *   service  "Mihrab Hadith manifest signing key"
 *   account  "hadith-manifest-<key id>"      e.g. hadith-manifest-2026a
 *   password the Ed25519 seed, base64
 *
 * — and is read from there, used and forgotten. The signature is checked
 * against the public key the APP carries before it is written, so a key
 * the app does not know cannot sign a manifest by mistake.
 *
 * upload-packs.sh runs this on the manifest it is about to publish.
 */
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import nacl from 'tweetnacl';

const SERVICE = 'Mihrab Hadith manifest signing key';
const ROOT = path.join(import.meta.dirname, '..', '..');

const args = process.argv.slice(2);
const keyAt = args.indexOf('--key');
const keyId = keyAt >= 0 ? args.splice(keyAt, 2)[1] : '2026a';
const file = path.resolve(args[0] || path.join(ROOT, 'build', 'hadith', 'v1', 'manifest.json'));

function fail(message: string) {
  console.error(`sign-manifest: ${message}`);
  process.exit(1);
}

const keysSource = fs.readFileSync(path.join(ROOT, 'src', 'hadith', 'manifestKeys.ts'), 'utf8');
const known: any = new RegExp(`'${keyId}':\\s*'([A-Za-z0-9+/=]+)'`).exec(keysSource);
if (!known) fail(`the app knows no key "${keyId}" (src/hadith/manifestKeys.ts)`);

let seed: any;
try {
  seed = Buffer.from(
    execFileSync('security', ['find-generic-password', '-s', SERVICE, '-a', `hadith-manifest-${keyId}`, '-w'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim(),
    'base64',
  );
} catch {
  fail(`no "${SERVICE}" for hadith-manifest-${keyId} in this Keychain`);
}
if (seed.length !== nacl.sign.seedLength) fail('the Keychain item is not an Ed25519 seed');

const pair = nacl.sign.keyPair.fromSeed(new Uint8Array(seed));
if (Buffer.from(pair.publicKey).toString('base64') !== known[1]) {
  fail(`the Keychain's key is not the "${keyId}" the app carries`);
}

const bytes = fs.readFileSync(file);
JSON.parse(bytes.toString('utf8')); // a manifest, or this stops here
const sig = nacl.sign.detached(new Uint8Array(bytes), pair.secretKey);
if (!nacl.sign.detached.verify(new Uint8Array(bytes), sig, pair.publicKey)) fail('the signature does not verify');
fs.writeFileSync(
  `${file}.sig`,
  `${JSON.stringify({ v: 1, alg: 'ed25519', key: keyId, sig: Buffer.from(sig).toString('base64') })}\n`,
);
console.log(`signed ${path.basename(file)} with ${keyId} → ${path.basename(file)}.sig`);

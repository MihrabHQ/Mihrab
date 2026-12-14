# Security

## Reporting a vulnerability

Please report security issues privately so we can address them before public disclosure. Open a **private security advisory** on GitHub for this repository, or email **mihrab@elghamri.se** if that is not available.

## Sync and local storage: what the design does and does not protect

Reported privately in November 2026 and changed in response; recorded here so the next reviewer does not have to rediscover it.

- **Folder sync trusts only devices you accept.** A device becomes a sync peer when you type its pairing code, or when it announces itself by writing to the shared folder and you accept it on the Sync screen after comparing fingerprints. A device's public key is public (it is in the clear in every file in the folder), so the ability to seal a file to it proves nothing about the sender; before this change an announced device was trusted on arrival, which made write access to the folder into read access to the record. Someone with write access can still delete or corrupt files and can make a device appear as waiting; they cannot read anything or be merged from.
- **The sync secret key and the peer lists are never stored in plaintext.** If the device's encrypted store (Keychain / Keystore) refuses them, sync is unavailable on that device, and Settings → Sync says so. The Homebrew macOS build, which cannot use the Keychain, therefore has no sync.
- **Records fall back to an unencrypted file rather than be lost** — journal, fasting, sunnah log, location — in the app's private folder, excluded from iCloud and Android backups, drained as soon as the encrypted store takes a write again. This is a deliberate availability trade for data whose loss is worse than its exposure on an already-compromised device.

### December 2026: a follow-up review

The same reporter reviewed 2.44.0 and reported privately on 14 December 2026. What was found, and what changed in 2.45.0:

- **The rule above was not kept underneath it, on Android and on the desktop app.** The shared code refused to write the sync secret key and the peer lists unencrypted, but two stores below it answered "saved" after writing plain text. Android's did when its encrypted file could not be opened, which is the ordinary case on a phone restored from a backup or set up from another phone: the file was in the backup and the Keystore key that opens it is not. The Windows/Linux app's did when there was no OS keyring, or on Linux only Chromium's fixed-password one. Both now refuse those values without real encryption and delete any plain copy an older build left. Android opens a second encrypted file when the first cannot be opened and moves ordinary records into it; neither file is in a backup or a device transfer any more. **A device whose sync secrets had been stored that way gets a new identity and has to be paired again.** Reaching the plain copy needed access to the device's private data or to a backup of it; no remote route was found.
- **An imported muṣḥaf file could be checked on one text and displayed from another.** A file chosen by hand could carry a second copy of each ayah for the content check to read. The check now always reads the text that is stored and shown. The downloads the app offers were not affected.
- **A malformed file in the sync folder stopped the round.** Someone with write access to the folder could leave a file that made the cipher throw, and the files after it went unread. It is now skipped. As above, write access to the folder can still delete or corrupt files; it cannot read anything.
- **Smaller:** a zip chosen for import is held to 48 MB inflated; the desktop app's file guard follows links and keeps the main process's own files from the page; two CI workflows' tokens are read-only.

Considered and left as they are, as design or hardening rather than vulnerabilities: Hadith packs are verified by structure and come from this project's own release over HTTPS, without a digest bundled in the app; a device you have accepted can write as any other accepted device, since all of them share the content key (accept only your own devices); the unencrypted fallback for ordinary records on iOS is excluded from backup on a best-effort call; the Keychain write deletes before it adds; and the CI's actions are pinned by version tag, with no dependency audit gate.

## Thanks

People who reported a vulnerability responsibly, and what came of it. Each is thanked in the release notes and named as a co-author in the history, so they appear among the contributors:

- **Ahmad Al-Khasawneh** ([ahmadkhasawneh92](https://github.com/ahmadkhasawneh92)) — November 2026: sync trusted a device that merely announced itself in the shared folder, and a refused encrypted write fell back to a plaintext copy that Android backups could carry off. Both fixed in 2.37.0 (see "Sync and local storage" above). December 2026, a follow-up review of 2.44.0: sync secrets stored unencrypted by the Android and desktop stores underneath that fix, an imported muṣḥaf checked on one text and shown from another, and a malformed sync file that stopped a round. Fixed in 2.45.0 (see "December 2026" above).

## What must not be committed

Do **not** commit or paste into issues/PRs:

- Android release keystores (e.g. `*.keystore`, `*.jks`) or `android/keystore.properties` with real passwords
- iOS distribution certificates, provisioning profiles, or App Store Connect API keys
- API keys, OAuth client secrets, or service account JSON for any backend
- Personal access tokens, SSH private keys, or `.env` files with secrets
- `local.properties` with machine-specific SDK paths (already ignored for Android when applicable)

Use `android/keystore.properties.example` as a template; keep real values only on your machine.

## Forks

If you fork this repo, update `src/config/httpIdentity.ts` so HTTP `User-Agent` strings point to **your** public source URL instead of upstream.

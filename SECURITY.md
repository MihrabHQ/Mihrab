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
- **An imported muṣḥaf file could be checked on one text and displayed from another.** A file chosen by hand could carry a second copy of each ayah for the content check to read. The check now always reads the text that is stored and shown. **And the check has a limit, which is now stated in the app:** it reads a file ayah by ayah against the Ḥafṣ text and has to allow for what a riwayah spells and divides differently, so it refuses a file that is not the Qur'an but cannot refuse one with a word changed. The app therefore carries the digest (SHA-512) of each muṣḥaf file this project publishes. A file that is exactly one of them is recorded as such; our own copy is refused if it is anything else; and a file that only passes the content check — one chosen by hand, or the publisher's own when our copy cannot be reached — is still installed, and Settings → Downloads says under it that it is not the exact file Mihrab publishes.
- **A malformed file in the sync folder stopped the round.** Someone with write access to the folder could leave a file that made the cipher throw, and the files after it went unread. It is now skipped. As above, write access to the folder can still delete or corrupt files; it cannot read anything.
- **On iPhone, iPad and the Mac, a failed write could lose the value it replaced.** The Keychain write deleted the old item before adding the new one. It now updates in place and adds only when there is nothing to update.
- **The unencrypted fallback's exclusion from backup was asked for and not checked.** On Apple platforms the copy is now kept only once it is marked as not for backup; if it cannot be, it is removed and the write fails. (On Android the file is outside what the backup includes.)
- **Hadith packs were taken from our copy on their shape alone.** The manifest beside them named each pack's SHA-256, but came from the same release, so it vouched for nothing. Unlike the muṣḥaf files, packs are corrected in place and a correction reaches the packs already on a device, so digests carried in the app would refuse every correction. Instead the manifest is now **signed** (Ed25519) when it is published, the app carries the public keys, and a pack is taken from our copy only as the file a signed manifest names — a first download as well as a correction. The private key is in the maintainer's Keychain, not in this repository or its CI, so that a compromise of the repository is not a compromise of the key; a second, spare key is kept offline and the app accepts either. Without a signed manifest in reach a pack is built from the original sources, as before.
- **A device you had accepted could write a file in another accepted device's name.** Every recipient of a file holds its content key, and nothing tied the body to the sender's wrapped keys. Each file now carries, for each recipient, the sender's own statement of what the file is (a digest of its sender, name, time and sealed body, under the same authenticated `box` as the key), and a file that does not match it is refused. A device on an older version writes no such statement and is still read; once a device has sent one, a file in its name without it is refused. So the protection is complete between devices that have all updated, and begins for each device with its first file from the new version.
- **A muṣḥaf fetched from a pasted link was measured only once it had all arrived.** It now goes to a file, the transfer is stopped past 48 MB, and the file is measured before it is read (in a browser, the response is read piece by piece and dropped past the limit).
- **Smaller:** a zip chosen for import is held to 48 MB inflated; the desktop app's file guard follows links and keeps the main process's own files from the page.
- **The build:** every CI action is pinned to a commit; the two workflows without a token scope are read-only; a pull request's new dependencies are checked against GitHub's advisories; a weekly job fails on an npm advisory rated high or critical in what ships; and the Windows and Linux installers carry a build provenance attestation (`gh attestation verify <file> -R MihrabHQ/Mihrab`). The twelve advisories rated high or critical on the day of the review were cleared by moving only the packages named.

Considered and not changed in 2.45.0:

- **npm advisories rated moderate, and those in tools used only to test** (Jest and what it brings), are listed by the weekly job and not cleared: two of the moderate ones are in native modules, and moving those wants a release of its own.
- **The Android and Apple builds carry no provenance attestation.** They are built and signed on the maintainer's machine and by Xcode Cloud, not in a GitHub workflow that could attest them. F-Droid builds its own copy from source.

### December 2026: the follow-up's own follow-up

The same reporter reviewed the 2.45.0 changes against the source on 15 December 2026, with the sender binding above first among them. He judged the binding sound for its threat model, and named state around it and three edges of the other fixes. What changed in 2.45.1:

- **The binding note could be lost while its file was acted on.** A bound file read while "this device binds" could not be saved was merged anyway, its removals carried out, and the next round would have taken an unbound file in the same name. Such a file now waits for a round in which the note is kept; nothing in it is merged or acted on before.
- **A device's binding was not kept while it waited to be accepted.** A bound file read while the device was still pending left no note, so after the accept an unbound file in its name was taken until its next bound one arrived. The pending record now keeps it, and the accept with it.
- **A device still on an older version was not visible as one.** Its files are still read, unbound, so another accepted device could write in its name. The Sync screen now says so under the device, with what to do: update it. It says so only once a file of that device's has been read.
- **The desktop app's sync folder was confined by spelling only.** Reading, writing and removing a file there checked its name for separators, so a link put in the shared folder could carry them to a file outside it, and a write went through a fixed `<name>.tmp` that could be planted beforehand as a link. Each now holds the file inside the folder by where links lead (the data folder's guard), a read refuses a link at its last step, and a write goes to a random temporary file created exclusively and is renamed into place. The regression tests reproduce both escapes against the old code.
- **The size limit held for one form of file only.** A compressed zip entry was held to 48 MB inflated; a stored entry and a plain file are now held to the same. And a file chosen by hand was read whole before its 32 MB limit was looked at, on Android, iOS and the desktop, so the film the limit was there to stop could still exhaust memory; each now checks the size first and reads no further than the limit.
- **"Kept out of the backup" was the library call's answer, not the file's.** On Apple platforms the mark is now set and then read back from the file, with the cached value dropped, and the plain copy is kept only when the file itself says it is excluded. Checked through the app on the iPhone simulator: the file kept carries `com_apple_backup_excludeItem`.

Considered and not changed in 2.45.1:

- **No size limit on the other downloads.** React Native's `fetch` resolves only once the whole body is in memory, so a check on the declared size in the shared fetch helper would run after the memory was spent; a real bound needs streaming to disk with a running count. The one address a user supplies, a pasted muṣḥaf link, is fetched that way and held to 48 MB (above). The rest come from fixed HTTPS hosts, and most are checked against pinned digests or the signed manifest. Not changed rather than given a check that only looks like one.

### December 2026: the project's own review

A review of 2.47.0 by the maintainer on 24 December 2026, of the source and the build, with one proof of concept. Nothing below was reported from outside or is known to have been used. What changed:

- **The desktop app's file guard could be walked around by a copy.** It looked at one path at a time, and a copy is recursive: a folder copied onto the data folder itself could replace the main process's list of granted sync folders, after which the sync calls read and wrote wherever the page said. It needed script already running in the page, which the review found no way to get. A copy, a move or a removal is now refused on the data folder itself, the data folder and folders in it are never sync folders, and a sync file's name is held to the same main-only check. The regression test runs the proof of concept against the real handlers.
- **The desktop app fetched any address the page gave it**, from the main process, which the page's Content-Security-Policy does not bind and which answers `file:` addresses. It now takes `https:` only.
- **The installed desktop app could be started as plain Node or have a debugger attached** by another program on the computer. Electron's fuses are now set when it is packed; a switch for automated runs is no longer honoured by a packaged app; and the main process's own file names are compared without regard to case, as Windows opens them.
- **The place kept for background location was in a plain file that backups carried**, on Android in a preferences file the backup rules included, on Apple platforms in `UserDefaults`; and the app handed the native side its coordinates at every start, whether or not the setting had ever been on. The place is now handed over only while "Update my location in the background" is on, kept in a file that is excluded from backups and device transfers (on Apple platforms the exclusion is read back from the folder before anything is written), and removed when the setting is turned off. The privacy policy says so.
- **A method pack already on the device was run on the strength of a stored hash.** The signature was checked when a pack was fetched; at later starts one stored value was compared with another. The signed index is now kept beside the pack, and before a stored pack is run the index must carry one of the build's keys' signature, name that pack, and the stored source must hash to what it says.
- **A link from any web page could start something.** `mihrab://` can be opened by any page or app, and three parameters acted on arrival: the recitation starting, a page opening as the khatmah's session, the month's share sheet. They are now honoured only from the app's own widgets, whose links carry a random per-install key (an intent extra on Android; on Apple platforms a parameter from the app group, taken off before the link is read). The same link from anywhere else opens its page and does nothing further. Every parameter a link can carry is listed in a test, so a new one is looked at before it ships.
- **On iPhone, iPad and the Mac the sync identity could travel in an encrypted backup** to a second device. The sync keys are now stored as this device only; the records in the same store still restore.
- **An update to a workflow's action merged itself whoever published the action.** Only GitHub's own actions (`actions/*`, `github/*`), pinned to a commit and touching nothing but the workflow files, now merge by themselves; anything else waits for a person.
- **Dependencies:** `npm audit --omit=dev` reports nothing for the app or the desktop app. Two advisories rated high were in a stylesheet parser that `react-native-svg` brings and the app never loads; it is overridden to the fixed release, and a test holds that it stays unused.

Checked and found sound: the signature check of the pack index (exact bytes, pinned keys, a serial that only rises); snapshot import (a fixed set of keys); the desktop window (sandbox, context isolation, a Content-Security-Policy without `unsafe-eval`, navigation and window-open handlers); Android's exported components and its one mutable PendingIntent; no web view and no cleartext traffic on Android or iOS; the workflows (every action pinned, no `pull_request_target`, read-only by default); no secrets in the tree.

Not covered: the sync protocol line by line (reviewed three times above), the PDF view and CarPlay, Microsoft Store packaging, anything specific to Windows, and nothing was run on a device.

## Thanks

People who reported a vulnerability responsibly, and what came of it. Each is thanked in the release notes and named as a co-author in the history, so they appear among the contributors:

- **Ahmad Al-Khasawneh** ([ahmadkhasawneh92](https://github.com/ahmadkhasawneh92)) — November 2026: sync trusted a device that merely announced itself in the shared folder, and a refused encrypted write fell back to a plaintext copy that Android backups could carry off. Both fixed in 2.37.0 (see "Sync and local storage" above). December 2026, a follow-up review of 2.44.0: sync secrets stored unencrypted by the Android and desktop stores underneath that fix, an imported muṣḥaf checked on one text and shown from another, and a malformed sync file that stopped a round. Fixed in 2.45.0 (see "December 2026" above). And a review of those fixes: the binding note's persistence and a pending device's binding, the desktop sync folder's confinement, one size limit for every form of import, and the backup mark read back from the file. Fixed in 2.45.1 (see "the follow-up's own follow-up" above).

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

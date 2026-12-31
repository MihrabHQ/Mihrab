# Distribution

How Mihrab gets from a `git push` to a user's phone. Three independent channels share one `main` branch.

```
                            ┌─────────────────────┐
                            │     main branch     │
                            └──────────┬──────────┘
                ┌──────────────────────┼──────────────────────┐
                │                      │                      │
        ┌───────▼────────┐    ┌────────▼────────┐    ┌────────▼────────┐
        │   F-Droid      │    │  Google Play    │    │   App Store     │
        │  (fdroiddata)  │    │ (Play Console)  │    │ (Xcode Cloud)   │
        └───────┬────────┘    └────────┬────────┘    └────────┬────────┘
                │                      │                      │
       fdroidRelease APK         playRelease AAB        Xcode Cloud build
       built by F-Droid CI       uploaded manually      from `main` push or
       from a public tag         to the Play Console    `vX.Y.Z` tag → TestFlight
```

Beside the three stores: **GitHub Releases** (what Obtainium installs) carries
the `githubRelease` APK, published as `Mihrab-vX.Y.Z.apk` by `release.sh` —
R8 on, ARM only, no Google libraries. It is no longer the F-Droid APK (it was
up to 2.25.0; see the `github` flavor below).

The Android `app/build.gradle` declares two product flavors (`fdroid` / `play`) plus a `beta` build type that sits next to release via `.beta` `applicationIdSuffix`. The iOS project has a single target that Xcode Cloud builds for both App Store and TestFlight.

---

## 1. Shared release flow (everyone first)

```sh
./scripts/release.sh --unreleased    # what is on main and has never shipped
./scripts/release.sh 2.14.0 --dry-run   # every check, and every build, then stop
./scripts/release.sh 2.14.0             # the whole thing
```

**One command, and it is the only supported way to cut a release.** It
bumps both platforms, stamps the site and the F-Droid recipe, builds all
three artifacts, publishes the tag, the GitHub release and the Homebrew
cask, and then runs `verify-release.sh` against what is live.

**Run it from a terminal, or inside `screen` or `tmux`.** Started from a
shell with no terminal (`nohup … &` from an agent's command runner, a
launchd job), it dies with that shell: 2.45.0 lost two attempts that way,
mid-tests, with no stop line. With neither it stops before anything and
prints the `screen -dmS mihrab-release …` line to use; `RELEASE_ANYWHERE=1`
is for a caller that has given it its own session some other way.

### Why it is a script and not a list

This section used to be that list, and §6 used to be a thirteen-step
version of it. Every release incident this project has had came out of
them — not from carelessness, but because a checklist is the wrong shape
for a job with an irreversible step in the middle:

| What happened | What the list said about it |
|---|---|
| 2.11.0 shipped **ad-hoc signed** — no team identifier, so codesign dropped every entitlement: no App Group, no widget data, no Keychain, and a new sync identity that orphaned every paired device's file | nothing; signing was not a step |
| A **tag was pushed before `main` landed**, naming a commit nobody could fetch — and a pushed tag is never moved here, so history had to be merged around it | right order, no enforcement |
| **Play rejected the release notes** at 500+ characters, found *after* the tag and release were public | nothing |
| **Fixes sat on `main` for days**, released to nobody, because nothing said so out loud | nothing |
| **Every Mac's widgets froze on upgrade**, fixed only by the cask's `postflight` | the list predates the Mac build |
| **Every Mac's widgets were removed on upgrade** — replacing the app drops the extension's PlugInKit record and nothing re-registers it, so WidgetKit has no provider and discards the placement | same postflight, second failure, found only because a user said so |
| **Eight releases shipped unnotarized**, 2.11.0 to 2.13.3 — Gatekeeper blocked the first launch of every Mac install and the cask carried a caveat apologising for it | notarization was a comment in `build-catalyst.sh` asking a human to run `notarytool`, and this file never mentioned it at all |
| **2.22.0 shipped without the Mac** — Xcode 27 turned a sub-12.0 macOS deployment target into a build error and the Catalyst build died at release time, with Android and iOS already built and every gate green | the Mac is the only platform built nowhere but a release, so a toolchain change that breaks it is invisible until the worst possible moment |
| **Five consecutive releases failed CI on GitHub**, 2.13.1 to 2.13.5 — every one of them for the same reason, and four failure mails arrived without anyone connecting them to the release that sent them | nothing; the cycle ran `jest` and `tsc` on the release machine and never once asked GitHub whether the same suite had passed there |

Both of the macOS entries above share a cause, and it is not a missing
check: **the release machine never installed the release.** It built the
artifact, inspected it, and stopped — while both failures only appear on a
Mac that *upgrades*. So the cycle now ends by installing what it just
published, with `brew upgrade`, and asserting the three things only a real
install can show: the version, a Gatekeeper-accepted stapled ticket, and a
widget extension registered without the app ever being launched.

The CI row has its own shape of cause. Local `jest` and `tsc` are not CI:
CI runs on a clean Linux checkout with a fresh install, none of this
machine's caches and none of its build artefacts, and it is the copy
everyone else reads to decide whether the tree is healthy. Nothing in the
cycle mentioned it existed, so a red `main` was invisible from inside the
only tool anyone ran — and a permanently red `main` teaches people to stop
opening CI at all, which costs more than the failure it is reporting. These
gates now ask, and they deliberately ask different questions:

- **preflight, everything on the very commit** — `ci.yml` on a push is the
  small check (types, lint, jest). The release starts `release-checks.yml` on
  the commit it is cut from, unless it is green there already, and waits: all
  of CI, Android as F-Droid builds it, iOS and the Mac where something of
  theirs has changed since they were last green, desktop and web. Up to an
  hour. Start it yourself beforehand and the release does not wait:
  `gh workflow run release-checks.yml --ref main`.

- **preflight** — the last *completed* `ci.yml` run on `main`. Not the
  newest, which is usually still in flight on the commit being released
  from; a gate that blocks for the length of every CI run is a gate people
  route around. A repo with no completed runs is a fresh clone, not a
  failure.
- **`verify-release.sh`** — the **tag's own commit**. `main` going green
  afterwards does not make the tag green, and the tag is what F-Droid
  builds from and what anyone bisecting checks out. Three outcomes, like
  the iOS check: green passes, red fails, and a run that has not finished
  prints `⧗` and holds the summary back, because release verification runs
  seconds after the push and "not finished" is not a verdict.
- **the last phase of the cut** — the same question, *waited for*.
  Verification runs seconds after the tag push, when the run does not
  exist yet, so on its own the second gate would never have had an answer
  during a cycle — which is exactly how five red releases went unremarked,
  reported only by a mail arriving later addressed to nobody. `ci.yml` is
  `jest` and `tsc` on ubuntu and everything irreversible is already done,
  so the cycle waits up to ten minutes for the verdict. A red one is a `⚠`
  and a non-zero exit, never a rollback: the tag is public and pushed tags
  are not moved here, so the recovery is forward and the preflight gate is
  what enforces it.

`v2.13.5` is the last tag that fails this check, and it cannot be fixed:
re-running a workflow re-runs the code at that commit, and pushed tags are
never moved here.

The script's one rule: **everything that can fail happens before anything
that cannot be undone.** Tests, the changelog limits, the Xcode Cloud
in-flight check, the signature and App Group of the *actual* zip about to
be published — all before the first `git push`. After that the order is
main → tag → GitHub release → tap, because each is only recoverable by
the one before it having already succeeded.

`--dry-run` stops at exactly that line, having done all the work and none
of the publishing.

### What runs: `scripts/release/`

The whole cycle is TypeScript, run by Node itself (22.6 or later; nothing to
install or build), so that each gate can be tested by running it. `release.sh`,
`verify-release.sh`, `build-catalyst.sh` and `build-ios-appstore.sh` are the
names people type: each hands its arguments over and exits with the tool's
status (0; 1 for a stop, a failed verification, or a release commit that fails
CI), and says so on an older Node. The shell scripts it was ported from stood
by until 25 December 2026, without being needed again,
and are in the history before it.

Taking them out showed that five gates written into the shell after the
TypeScript had taken over were never asked: that `../mihrab-methods` is
current and the app's copies match it, that compiled and as written draw the
same, that a build with the React Compiler has been lived with (said, not
held), and that the APK keeps what a hardened Android asks. They are asked
now. A gate is written once, in `scripts/release/`, with a test that runs it.

The parts also run on their own:
`node --experimental-strip-types --no-warnings scripts/release/main.ts
xcode-cloud runs 3` (and `verify vX.Y.Z`, `catalyst`, `ios-appstore`,
`appstore-metadata --dry-run`).

### The two stores it submits to itself (since 2026-12)

Play and the App Store used to be "still yours to do". The TypeScript
release now does both (`scripts/release/stores.ts`).

- **Before anything is public (G1).** Once the bundle is built, Play is
  handed it and asked whether it would take it:
  `play-release.ts publish --dry-run`, an edit that is validated and
  deleted. A refusal is a stop, and a `--dry-run` of the release asks too.
- **Play (G2).** After the release is out and verified,
  `play-release.ts publish`: the bundle to the production track with the
  release notes of its versionCode, and to the internal track, sent for
  review.
- **The last release still waiting for review (G3, first).** App Store
  Connect allows one editable iOS version, so a release cut while the last
  one is "Waiting for Review" replaces it:
  `main.ts appstore-replace-pending X.Y.Z` waits until X.Y.Z's build is
  VALID (never before: the old one keeps its place in the queue until there
  is something to replace it with), cancels the review submission holding
  the old version and renames that version X.Y.Z, which the steps below then
  write to and submit. A version **in review** right now is left alone (a ⚠;
  remove it in App Store Connect if it should go). `KEEP_PENDING=1` skips
  this. The old version's What's New was never shown to anyone: fold what is
  still news into X.Y.Z's notes. Play needs no such step: a new production
  release replaces the one in review.
- **App Store (G3).** `appstore-metadata --create X.Y.Z` writes the listing
  and What's New; then `appstore-submit.py X.Y.Z --dry-run` is asked each
  minute, for up to an hour (`APP_STORE_WAIT_MIN`), until the build has
  arrived and is processed; then `appstore-submit.py X.Y.Z` attaches it and
  submits the version to App Review. It goes on sale when Apple approves it.
- G2 and G3 never stop the release, which is public by then. A store that
  did not take it is a ⚠ with the command to run, a line in the summary, and
  exit status 1.
- `SKIP_PLAY=1` sends nothing to Play. `SKIP_APP_STORE=1` is as before: no
  build, so nothing to submit. `NO_STORE_SUBMIT=1` builds and uploads as
  before and submits to neither store.

**Each store's What's New is about its own platform and names no other.**
Nobody reads the notes at a console any more, so preflight does (P7c,
`storeNotes`), before anything is built:

- **Play** (and F-Droid, which prints the same file):
  `fastlane/metadata/android/<locale>/changelogs/<code>.txt` may say
  "Android" and may not name the iPhone, iPad, iOS, the Mac, CarPlay, Apple,
  the App Store, TestFlight, Windows or Linux (`NOT_ANDROID`, `NOT_APPLE`).
- **App Store:** its own note where one is written,
  `fastlane/metadata/ios/<locale>/changelogs/<code>.txt` (4000 characters),
  per language; without one, Play's note for that language with every line
  naming Android left out. A note of its own that names Android, Play,
  F-Droid, Windows or Linux is a stop. Write one whenever the release has
  something for the iPhone alone, since Play's notes can no longer carry it.
- The in-app notes (`release-notes/`) are not a store's: they still name the
  platform a bullet is for, so the sheet can group it.

### What it still cannot do for you

- **Microsoft Store**: a new submission in Partner Center, with the
  packages and the What's new files the summary points at.
- **A store that said no**: the summary prints the command.
- **App Store, when the build did not arrive within the wait**:
  `./scripts/appstore-submit.py X.Y.Z` once it is in App Store Connect (§4,
  "App Store submission"). The release script already started the build, on
  the commit it tagged: it un-pauses the workflow, starts a run and pauses it
  again, all inside one step. Watch it with `./scripts/xcode-cloud.py runs
  3`.

  **Do not push to `main` until it finishes.** A second push cancels the
  run (the workflow sets `autoCancel`), and the build that reaches App
  Store Connect is then built from the newer commit rather than the tagged
  one — 2.13.1's own run #550 was cancelled this way, minutes after the
  tag.

  If the script reported that Apple would not start the run — `HTTP 500
  UNEXPECTED_ERROR` from `POST /v1/ciBuildRuns`, which is how App Store
  Connect says *rate limited* — nothing is building. Retry when it clears;
  it re-pauses itself either way:

  ```sh
  ./scripts/xcode-cloud.py resume && ./scripts/xcode-cloud.py start
  ./scripts/xcode-cloud.py pause
  ```

### The Mac builds with the same Xcode as everything else

**It did not, from 2.22.0 to 2.27.** Xcode 27 made a macOS deployment
target below 12.0 an error, the Catalyst build reported 10.15 for 105
targets, and nothing that set `MACOSX_DEPLOYMENT_TARGET` moved it. The Mac
was pinned to a second Xcode 26 kept at `/Applications/Xcode-26.app`.

The cause (found 2026-09-29, rewrite plan step 5.1): a Catalyst build has
no macOS deployment target of its own. Xcode derives it from
`IPHONEOS_DEPLOYMENT_TARGET` through the SDK's iOS-to-Catalyst version map
(`SDKSettings.json`, `iOSMac_macOS`), and that map has no entry for 15.1 —
the app's iOS minimum — so every target at 15.1 fell back to the Catalyst
floor, iOS 13.1 = macOS 10.15. Catalyst builds now say iOS 15.2
(macOS 12.1) through `[sdk=macosx*]`, on the app target in
`PrayerApp.xcodeproj` and for the pods in the Podfile; iOS stays at 15.1.
`__tests__/catalystDeploymentTarget.test.ts` holds the configuration.

So the Mac app needs **macOS 12.1** or later (it was 10.15), and it is
built for Apple silicon only (`arch=arm64` in the build). The Homebrew
cask says the same — `depends_on macos: :monterey` (a cask can only name
a major version) and `depends_on arch: :arm64` — and `verify-release.sh`
reads both off the published app and fails a release whose cask asks for
more or less. It asked for Ventura from the day the tap was made until
2026-09-29, a guess nothing compared with the app. Its widgets need macOS 14: the widget
extension's own minimum is iOS 17.0, which the same map reads as 14.0, so
on 12 and 13 the app runs without them. `build-catalyst.sh` prints both
minimums off the signed product and stops if the app's is below 12. `Xcode-26.app` is no longer needed.
`CATALYST_DEVELOPER_DIR` still names a toolchain outright, for trying one
Xcode against another:

```sh
CATALYST_DEVELOPER_DIR=/Applications/Xcode-beta.app/Contents/Developer ./scripts/build-catalyst.sh
```

If a Catalyst build ever reports 10.15 again, look first for a target
whose iOS minimum is not in that version map.

**If the Mac genuinely cannot be built**, a release can still ship the
other two: `SKIP_CATALYST=1 ./scripts/release.sh X.Y.Z` skips the build,
the zip as an asset and the cask bump together. The cask is deliberately
left pointing at the last version that *has* a zip — one naming a version
without one 404s on every `brew install` — and `verify-release.sh` will
fail its five Mac checks, which is correct rather than something to
silence. Ship the Mac afterwards by building the zip, `gh release upload`
it onto the existing tag, then bumping the cask's version and sha against
the *published* zip and pushing the tap.

For beta tags, swap the Gradle commands for `assembleGithubBeta` (the
APK on the GitHub release) / `bundlePlayBeta` and mark the GitHub release as **prerelease** — the
script does production tags only.

---

## 2. F-Droid

F-Droid builds the APK themselves on their CI from a public tag. We don't ship a built APK to them — we ship a recipe and a git tag.

### Files

| Path | Role |
|---|---|
| `contrib/fdroid/com.prayer_times.yml` | **Local copy of the recipe**, source of truth in this repo. |
| `~/git/fdroiddata/metadata/com.prayer_times.yml` | **Upstream copy**, now merged into `fdroid/fdroiddata` master. |
| https://f-droid.org/packages/com.prayer_times/ | **The listing.** Live once F-Droid's builder has run against a tag. |
| `contrib/fdroid/README.md` | The submission-kit README. Outside contributors read this. |
| `contrib/fdroid/PRE_MERGE_CHECKLIST.md` | Local sanity checks before pushing. |
| `contrib/fdroid/MERGE_REQUEST.md` | Suggested MR title / description for GitLab. |

### Per-release flow

**Since the MR merged (1 Aug 2026) there is nothing to do per release.** The
recipe carries `AutoUpdateMode: Version` + `UpdateCheckMode: Tags`, so
F-Droid's own checkupdates bot adds each new version from the git tag. Two
consequences worth holding on to:

- **Do not delete or move a pushed tag.** The bot may already have written a
  build entry pointing at it, and F-Droid's build then fails on a missing ref.
- Only file an MR by hand if the *recipe* itself has to change — a new NDK, a
  new gradle prop, a new source dependency — not for a version bump.

#### When the recipe has to change

The bot copies the last version's entry, so what is wrong in it is wrong in
every version after. `node scripts/ci/fdroid-recipe.ts --upstream` holds
F-Droid's to the app — a file it names that is gone, an NDK we no longer use —
and a release says so (P14); a test holds our copy. Then, once the new version
is tagged:

1. On a branch from `upstream/master` in `~/git/fdroiddata`, add one entry for
   the new version under `Builds:` with our copy's lines (`commit:` the tag's
   full hash) and set `CurrentVersion` and `CurrentVersionCode`. A version
   that failed there is left out: F-Droid needs no entry for it, and its tag
   stays where it is.
2. `fdroid rewritemeta com.prayer_times`, `fdroid lint com.prayer_times`, and
   open the merge request. The bot's own one for the failed version can be
   closed with a link to it.

The manual flow below is kept for that case, and for anyone forking this
setup from scratch.

1. Bump versions (step 1 of the shared flow).
2. Tag the release `v2.x.y` and push the tag. **The recipe references tag refs, not commit hashes** — F-Droid CI enforces this.
3. Edit `contrib/fdroid/com.prayer_times.yml`:
   - Add a new entry under `Builds:` with the new `versionName`, `versionCode`, and `commit: v2.x.y`.
   - Update the trailing `CurrentVersion:` and `CurrentVersionCode:`.
4. Mirror to the fork:
   ```sh
   cp contrib/fdroid/com.prayer_times.yml ~/git/fdroiddata/metadata/com.prayer_times.yml
   ```
5. Commit + push both repos:
   ```sh
   git -C ~/git/PrayerApp     add -A && git -C ~/git/PrayerApp     commit -m "fdroid metadata: bump to vX.Y.Z (versionCode N)"
   git -C ~/git/PrayerApp     push
   git -C ~/git/fdroiddata    add -A && git -C ~/git/fdroiddata    commit -m "com.prayer_times: bump to vX.Y.Z (versionCode N)"
   git -C ~/git/fdroiddata    push                       # to the fork, branch add-com.prayer_times
   ```
   The MR auto-updates the moment the fork branch advances.

### Local sanity build

```sh
./android/gradlew -p android assembleFdroidRelease
# → android/app/build/outputs/apk/fdroid/release/app-fdroid-release.apk
```

That APK is **not** what goes on GitHub Releases any more (it was, up to 2.25.0).

### The `github` flavor (GitHub Releases / Obtainium)

```sh
./android/gradlew -p android assembleGithubRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
# → android/app/build/outputs/apk/github/release/app-github-release.apk
```

`release.sh` builds it and publishes it as `Mihrab-vX.Y.Z.apk`. It exists because the F-Droid APK was shaped by F-Droid's CI, not by phones: R8 off (until the release after 2.37.0) and all four ABIs made it 84 MB against Play's ~36 MB per device. The `github` flavor keeps R8 and resource shrinking on and packages `arm64-v8a` + `armeabi-v7a` only (`ndk.abiFilters`). Like every flavor it has no Google Play Services, Firebase or Play Core — `release.sh` checks the dex before publishing — and "Rate Mihrab" opens GitHub rather than the Play Store. Same applicationId and signing key as earlier GitHub APKs, so Obtainium installs update in place. Gradle refuses to build it (or play) in the same invocation as fdroid, and refuses to debug-sign it.

### What the `fdroid` flavor does differently

- **No billing dependency anywhere** — the tip jar and `react-native-iap` were removed from the project, so no flavor pulls one in.
- **No Google Play Services** — the location code is the app's own (`android/app/src/main/java/com/prayer_times/geolocation/`, once a patched `@react-native-community/geolocation`) and uses AOSP `LocationManager` only; there is no `play-services-location` in any build.
- **No ABI splits** — split APKs are only enabled for `playRelease` (guarded by `wantsPlayRelease` in `app/build.gradle`). The F-Droid build is a single universal APK, which is what their CI recipe expects.

### Windows, Linux and Mihrab Web (`desktop/`)

The React Native app rendered with react-native-web in Electron — see
`desktop/README.md` and, for who looks after it, `desktop/MAINTAINING.md`.
Nothing about it is built on this Mac, and a release asks one thing of a
person here: the Microsoft Store submission. What a `v*` tag sets going:

| Channel | How it gets the release | When |
|---|---|---|
| GitHub release | `.github/workflows/desktop.yml` builds on real Windows and Linux runners, launches and installs each package, and attaches `Mihrab-X.Y.Z-win-{x64,arm64}.exe`, `-linux-{x86_64,arm64}.AppImage`, `-linux-{amd64,arm64}.deb` and `-linux-{x86_64,aarch64}.rpm` to the release `release.sh` publishes | about 40 minutes after the tag |
| apt, dnf, zypper, pacman | `MihrabHQ/packages` (`publish.yml`), started by the tag's Desktop run once the installers are attached, and hourly as a second chance, takes the deb and rpm from the latest release, builds the repositories with that tag's `desktop/packaging/`, signs them and serves them at mihrabhq.github.io/packages | minutes after the installers |
| AUR `mihrab-bin` | the same run, once `AUR_SSH_KEY` is set there — not yet: there is no AUR account | — |
| Microsoft Store | **by hand**, like Play. The release fetches the tag's `.appx` packages (x64 and arm64) and `whats-new-{en,sv,ar}.txt` into `~/Downloads/mihrab-store-<version>` once the Desktop run is green, and its summary names the files; upload them in Partner Center as a new submission | once the Desktop run is green, then certification |
| Scoop | `MihrabHQ/scoop-bucket` (`update.yml`), started by the tag's Desktop run once the installers are attached, and hourly as a second chance, points `bucket/mihrab.json` at the latest release once its `.exe` installers are attached, installs, starts and removes it on x64 and Arm64 Windows runners, and pushes only then | minutes after the installers |
| winget | the Store's package: `winget install 9N43KNMJHBWV` installs and updates from the Microsoft Store, so it follows the Store submission. (`MihrabHQ.Mihrab` was proposed to microsoft/winget-pkgs from 2.42.0 to 2.45.0, never merged, and is no longer proposed.) | with the Store |
| Mihrab Web | `MihrabHQ.github.io` (`publish.yml`), started by the tag's Desktop run once the installers are attached, and hourly as a second chance, builds the web app from the latest release's tag, reusing the Qur'an files it already serves, fetches the Hadith packs from `data-hadith-v1` (reusing those it already serves when their SHA-256 matches), and writes the tag to `version.txt` | minutes after the installers |

**Started, not waited for.** "Hourly" is GitHub's word, not its promise: a
busy schedule runs when it gets to it, and on 15 December 2026 the
repositories, Scoop and the web all still served earlier releases many hours
on. So the tag's Desktop run starts all three itself (`downstream` in
`desktop.yml`) with the mihrab-automation App's token. That App has to be
installed on MihrabHQ/packages, MihrabHQ/scoop-bucket and
MihrabHQ.github.io (Organization settings › GitHub Apps); without it the job
warns and the schedules are the only way in, as before.

The installers are attached only while the repository variable
`DESKTOP_RELEASE` is `true` (Settings → Secrets and variables → Actions →
Variables). `desktop/package.json` and its lockfile are stamped by
`sync-version.ts` with everything else and go into the release commit — a
tag with the previous desktop version would build installers the Store
refuses, since a package must be newer than the last. `verify-release.sh`
checks the installers, the repositories and the web (V13); until each has
caught up it is pending, not failed.

The app is built and launched every night on Linux, and before every release on
Windows too (`release-checks.yml`). A push does not wait for it, so a change to
the app that breaks the desktop still lands; the release stops on a red one.

Not yet: code signing on Windows (SmartScreen warns on the .exe; Scoop
unpacks it without running it, and the Store and winget's Store package are
signed by Microsoft), and the AUR.

### F-Droid CI rules (`rewritemeta` linter)

Mechanically enforced; ignore at your peril:

- Multi-line `curl` commands in `sudo:` MUST keep a **trailing space before the indented URL line**.
- Build entries MUST use **tag refs** (`commit: v2.1.0`), never commit hashes.
- One entry per `Builds:` block per target.
- The `Name:` field, if present, MUST appear AFTER `Changelog:` (we hit this in v2.0.13).

For known build pitfalls — Kotlin 2.2 SAM regressions, RemoteViews allowed-views, JDK 17 install via curl — see the agent memory file `~/Library/Application Support/Claude/.../memory/fdroid_ci_safeguards.md`.

---

## 3. Google Play

After `release.sh` has built the bundle, `node scripts/play-release.ts publish` uploads it and puts it on the production track with the release notes of its versionCode (`--dry-run` validates and changes nothing; `--fraction 0.2` for a staged rollout; `status` says what each track holds). It is a step of its own, after the release, and not yet one of the release tool's. The Console (below) still works.

### Internal testing (unreleased builds from Play)

`node scripts/play-release.ts internal` builds the working tree as a Play bundle and puts it on the internal testing track: no review, there within minutes, for the addresses on the track's tester list (Console › Internal testing › Testers; opt in once at <https://play.google.com/apps/internaltest/4701249046448341819>). `--dry-run` builds, uploads and validates, and changes nothing. The service account needs "Release apps to testing tracks" on the app as well as the production permission (granted 2026-12-11; without it `edits.validate` answers 403).

- **The build number is its own.** `build.gradle`'s `versionCode` is the shipped release's (the site and the F-Droid recipe are stamped from it, and `siteVersion.test.ts` holds them to it), so an internal build is given one on the command line (`-PinternalBuildNumber=N`). The script picks N: the first after the shipped code, after every code in `android/play-internal-codes.txt` and after every code Play holds. It writes N into that file. **Commit the file.**
- **The release steps over those numbers.** Play never takes a code twice, and says so only at the upload, which is after the tag. `release.sh` (and `scripts/release/common.ts` `nextCode`) take the first code after `build.gradle`'s and after every one in the file: 2.43.0 (306), then internal 307, makes the next release 308.
- **A release goes to the internal track too.** `publish` puts the release on production and, in the same edit, on the internal track, whole. A phone that installs from the internal track therefore has every test build and every release, each the moment it is published, and is never left on a test build while the release waits for Google's review. The codes only go up, so Play always offers it the newest of the two.

### The testing channel on GitHub (the same builds, for Obtainium)

[MihrabHQ/Mihrab-testing](https://github.com/MihrabHQ/Mihrab-testing) is a README and releases, and no code. `play-release.ts internal` publishes there what it put on the internal track, the same commit under the same number, and so does a release (`scripts/release/stores.ts`, G4). `scripts/github-testing.ts` does it: it builds the `github` flavour, holds the APK to its number and to the release key, and writes the notes from the lines `CHANGELOG.md` gained since the last test build.

- **Another repository**, because F-Droid finds versions among this one's tags (`UpdateCheckMode: Tags`), and everyone who watches it is mailed for each release.
- **The number is in the name**, `3.1.0-381`, on the release and in the APK (`-PinternalVersionName`). Obtainium compares the two, and stops comparing where they cannot be matched.
- **Only a commit that is on `main`** is published: the build is public, and says which commit it is of.
- **Who can take it**: a phone with the GitHub APK (Obtainium's), in place, both ways round: the next release has a higher number and installs over a test build. A copy from Play or F-Droid is signed with another key and would have to be uninstalled.

### Copies from elsewhere

A copy installed from anywhere else (F-Droid, GitHub, `adb`) is signed with another key than Play's, so Play cannot update it: it has to be uninstalled first, which loses its data unless it was exported, and its Do Not Disturb access. The same holds the other way: once the phone runs Play's copy, a locally built APK will not install over it.

**API access is set up (2026-11-28).** Google Play Developer API (Android
Publisher v3), with a service account's JSON key in `~/.config/mihrab/`
beside `asc.json` (never in the repo); which account and what it may do is
in the maintainer's local notes. Package: `com.prayer_times`.

An upload is an *edit*: `POST /applications/com.prayer_times/edits`, upload
the AAB to it (`edits.bundles.upload`), set the `production` track's release
with its `releaseNotes` per language (from
`fastlane/metadata/android/{en-US,sv-SE,ar}/changelogs/<versionCode>.txt`),
then `edits.commit`. An edit that is not committed changes nothing, so a
check can open one, read it and delete it. The token is a JWT signed with
the key's `private_key` (scope `https://www.googleapis.com/auth/androidpublisher`),
exchanged at the key's `token_uri`.

### Build

```sh
# Production AAB
./android/gradlew -p android bundlePlayRelease
# → android/app/build/outputs/bundle/playRelease/app-play-release.aab

# Beta AAB (separate channel, .beta applicationId suffix)
./android/gradlew -p android bundlePlayBeta
# → android/app/build/outputs/bundle/playBeta/app-play-beta.aab
```

### Signing

`android/keystore.properties` (gitignored). Required keys:

```properties
storeFile=mihrab-release.jks
storePassword=...
keyAlias=mihrab
keyPassword=...
```

The Gradle `wantsPlayRelease` guard in `app/build.gradle` REFUSES to fall back to debug signing for `playRelease` / `playBeta`. If `keystore.properties` is missing or incomplete, the build fails loudly rather than producing an unsigned-for-Play binary.

### Upload

1. Open https://play.google.com/console.
2. App: **Mihrab** (`com.prayer_times`).
3. Release → **Production** (or **Open testing** / **Internal testing** for staged rollouts).
4. **Create new release** → upload `app-play-release.aab`.
5. Paste the release notes from `CHANGELOG.md`.
6. Roll out — typically Internal → Open → Production over a week.

### Background location: the declaration (once, with the first release that has it)

From the release after 2.38.3 the `play` flavor declares `ACCESS_BACKGROUND_LOCATION`
(`android/app/src/play/AndroidManifest.xml`) for the optional "Update my
location in the background". Play will not roll a release with it out
until the **Location permissions** declaration is filed — and the form
only appears after a bundle with the permission has been uploaded. So, at
the first release that has it:

1. Upload `app-play-release.aab` to the release as usual. Do not roll out yet.
2. **App content** (Policy and programmes → App content) now lists
   **Location permissions** under "Action required". Open it.
3. Background location: **yes**. The feature (paste; 499 characters, the field takes 500):

   > Mihrab shows the five daily Muslim prayer times and sends an alert at each one, and prayer times depend on where the user is. With the optional setting “Update my location in the background” (Settings → Location, off by default), when the user travels the app moves its prayer alerts and home-screen widgets to the city they are in without being opened, so the alarms do not go off at the times of the city they left. It acts only on a move of 20 km or more; location is never sent to the developer.

4. The video (38 s, made 2026-11-23 on the Android 17 emulator, kept
   outside the repository as a binary: the maintainer's
   `~/Downloads/Mihrab-Play-background-location.mp4`) shows, captioned:
   the widget on Stockholm, Settings → Location, the app's own explanation,
   Android's "Allow all the time", the setting on, the app closed and the
   phone moved, and the widget and alerts on Gothenburg with the app still
   closed. To make it again: an emulator with a mock location, the
   setting turned on while `adb shell screenrecord` runs, the app swiped
   away, the mock location moved, and up to fifteen minutes' wait (the
   passive listener's interval). Upload it to YouTube as **Unlisted** and
   paste the link.
5. Save, then send the release for review. Review of the declaration can
   take longer than an ordinary update; the release waits on it.

If Play turns the declaration down, the setting can ship off the Play build
alone: remove the permission from `src/play/AndroidManifest.xml` — the
row hides itself where the build does not offer it — and say so in the
release notes.

### Listing copy

`fastlane/metadata/android/en-US/`:

```
fastlane/metadata/android/en-US/
├── title.txt
├── short_description.txt
├── full_description.txt
├── changelogs/
│   └── 149.txt           # one file per versionCode
└── images/
    ├── icon.png
    ├── featureGraphic.png
    └── phoneScreenshots/
```

The Play Console reads from these, and F-Droid copies the screenshot folders
into its own repo at build time — so what is on the F-Droid listing is
whatever these folders held at the tagged commit. They hold the same
captioned panels as Play (`branding/tools/panels/publish.py` writes both).

**F-Droid never deletes a screenshot it has copied.** fdroidserver copies
every file in `phoneScreenshots/` into `repo/com.prayer_times/en-US/` and
has no cleanup step, so a file renamed here becomes a *second* screenshot on
the listing, under the old name, until an F-Droid admin removes it by hand.
Overwrite in place; never rename. (Seen 2026-09-11: four July captures
under old names — `2_quran`, `3_duas`, `4_tasbih`, `5_fasting` — were still
on the listing beside the current seven.)

**The file names are the order.** fdroidserver lists a folder with Python's
`sorted()` on the path (`update.py`, `ingest_screenshots_from_repo_dir`), and
the index, the website and every client show that order. Nothing else — not
the fastlane order, not the date — has a say. So:

- A name says where a picture stands, not what is in it. `publish.py` writes
  panel *i* under the *i*-th name of the sorted list (`FDROID_NAMES`,
  `FDROID_EN_NAMES`); to reorder the listing, reorder the **panels** in the
  set, never the names.
- **en-US has thirteen phone names, every other language nine.** The four
  old names above were never removed (the request in fdroid/admin#377 was
  withdrawn on 2026-12-07): they carry current panels instead.
  `sets/fdroid-en.mjs` is the English set — thirteen panels, in listing
  order — and the names it lands on are, in order: `1_home`, `2_mushaf`,
  `2_quran`, `3_duas`, `3_month`, `4_duas`, `4_tasbih`, `5_fasting`,
  `5_tasbih`, `6_journal`, `7_qibla`, `8_qibla`, `9_hifz`. Other languages
  get Play's eight and the devices panel under the nine.
- **The count is fixed too.** Thirteen English panels and nine elsewhere, no
  fewer: a name left without a panel keeps showing its old picture.
  `publish.py` stops when the numbers differ.
- A new name is for good, and is added only where it sorts after the last
  one. `10_x` sorts before `2_x`: one digit, or a letter after it. Add it to
  `FDROID_NAMES` and to `__tests__/fdroidScreenshotNames.test.ts`.

**When a release changes the previews** (after `build.mjs`, with
`build.mjs fdroid-en` among the sets):

```sh
sh branding/tools/artwork.sh              # once: the captures and panels, from MihrabHQ/mihrab-artwork
python3 branding/tools/panels/publish.py
python3 branding/tools/fdroid_served.py   # what F-Droid serves now, against these folders: no STALE line
python3 branding/tools/verify_store.py    # ALL STORE ASSETS PASS — it compares each picture with its panel, in F-Droid's order
```

`fdroid_served.py` reads F-Droid's public index and lists, per language, the
names it shows in the order it shows them; a name it serves that these
folders lack is a picture that would stay on the listing. Nothing is sent to
F-Droid: the next tagged build copies the folders, and the listing changes
when that build is published — a few days after the tag.

### Flavor specifics

- **`play` flavor**: Google Play Services for location. The `PrayerBuildInfo` native module still exposes the flavor to JS, now only so `rateApp` knows whether there is a Play Store to open.
- **ABI splits**: per-ABI APKs (`armeabi-v7a`, `arm64-v8a`, `x86`, `x86_64`) for the Play upload, `universalApk = false`. Cuts download size ~3-4× per device.
- **R8 minification**: on (`enableProguardInReleaseBuilds = true`). Rules in `android/app/proguard-rules.pro` — keep `com.prayer_times.**` and any new RN-bridged native modules.

---

## 4. App Store / TestFlight (iOS)

Normally via **Xcode Cloud**, which handles signing, archiving and upload.

**There is a local path too, and it is not a fallback of last resort:**
`./scripts/build-ios-appstore.sh` archives, exports a signed `.ipa`,
validates it and uploads through `altool` with the API key in
`~/.config/mihrab/asc.json`. `--no-upload` stops after validation.

It exists because Xcode Cloud is one service on one company's weather —
on 2026-09-11 `POST /v1/ciBuildRuns` answered HTTP 500 for an hour, with
nothing to fix and no way to ship — and because until that same day this
account had **no distribution certificate at all**: every App Store build
Mihrab had ever shipped was signed by a cloud-managed certificate held on
Apple's side. Building locally needs your own `Apple Distribution`
certificate in the login keychain (Xcode → Settings → Accounts → Manage
Certificates → + → Apple Distribution), and its private key is the
irreplaceable half — a `.cer` from the developer portal is only the
public one.

Know what it does not prove: a local export signs against provisioning
profiles already on the machine, which is exactly how builds 520-522
archived green here and failed in the cloud. The script's entitlement
gate reads what each embedded appex actually claims in the built archive
and refuses to export on the specific mismatch that cost those three
builds, but a green local run is still not a green cloud run.

### Workflows

Connected in Xcode → Settings → Accounts → Xcode Cloud. ONE workflow,
named **Default**, configured to start on branch changes to `main` — a tag
push has never started anything, whatever an older version of this page
said.

**It is ENABLED, and a release is the only thing pushed to `main`.**
Changed 2026-09-11. Work accumulates locally and goes up when a release
goes up, so "every push builds iOS" and "only a release builds iOS" are
the same sentence, and no arming or disarming happens around a release.

Two things make that safe, and both are worth checking before you rely
on it. The dataset crons push on their own schedule — the workflow's
start condition skips them with `DO_NOT_START_IF_ALL_FILES_MATCH` over
**`data` and `src/providers/data`**; the second directory was added the
same day, and without it the rule skipped nothing, because every bot
commit writes a seed file under `src/providers/data` as well as the
dataset under `data`. And `release.sh` no longer starts a run blindly:
`xcode-cloud.py ensure <sha>` waits for the push's own run and starts
one only if the trigger silently did not fire, because two concurrent
runs do not race — they both die.

`pause` and `resume` still exist for the day either of those stops
being true. The paragraph below describes that older arrangement:
`isEnabled` false on the workflow, so no push builds anything —
`scripts/release.sh` arms it for the few seconds it takes to start a run on
the commit it just tagged, then disarms it. The pause is a `trap`, so it
happens on every path out of the script, including an abort: an armed
trigger left behind is the failure this whole arrangement exists to
prevent.

By hand, if you ever need it:

```sh
./scripts/xcode-cloud.py resume   # pushes to main build again
./scripts/xcode-cloud.py start    # build now (refuses while paused)
./scripts/xcode-cloud.py pause    # back to silent
```

WHY IT WAS PAUSED, since a paused build system is the kind of thing that
looks like an accident. Every run posts its result to GitHub as a commit
status called `PrayerApp | Default`, and on a public repository every
status is public — there is no way to report it privately. A run that is
cancelled, rate-limited or red therefore leaves a red X on the commit for
anyone reading the repo, sitting next to five green GitHub Actions checks
and saying nothing true about the code. Runs #724–#728 were all
`COMPLETE/CANCELED`, so `main` wore an X it had not earned.

The cost was that iOS shipped only when someone ran `start`, and
`./scripts/xcode-cloud.py shipped X.Y.Z` reported the version as never
having reached App Store Connect until they did. Enabled, the trade runs
the other way: the release's own push starts the run, and the discipline
that keeps `main` clean of red X's is that nothing but a release is
pushed to it.

The same Xcode workspace builds both. There's no Fastlane lane, no `xcrun altool` upload — Xcode Cloud signs the build with the App Store Connect cert + provisioning profile, and runs the iOS Distribution upload itself.

### Local builds

Only used for verification / debugging. Open `ios/PrayerApp.xcworkspace` in Xcode and Run, or:

```sh
cd ios
xcodebuild -workspace PrayerApp.xcworkspace -scheme PrayerApp \
  -configuration Debug \
  -destination 'platform=iOS Simulator,name=iPhone 17' \
  -derivedDataPath build/sim -quiet build

xcrun simctl install booted build/sim/Build/Products/Debug-iphonesimulator/PrayerApp.app
xcrun simctl launch booted com.hassan.prayerapp
```

Local builds use "Sign to Run Locally" / "Personal Team" signing — they won't run on a real device without a paid Apple Developer account.

### Version bumps

Every `vX.Y.Z` tag must have a matching `CURRENT_PROJECT_VERSION` in `project.pbxproj`. Xcode Cloud reads this directly when archiving; if the build number is the same as a previous TestFlight build, App Store Connect rejects the upload.

**This is why the Default workflow does not build data-only pushes.** The
dataset bots (the workflows that rebuild the national tables, such as
`.github/workflows/habous-dataset.yml`) commit refreshed prayer times to
`main` without touching app code, so the version is unchanged from
the release before it — and every one of those pushes started a nine-minute
archive that could only ever die at "Preparing build for App Store Connect
failed", a duplicate build number (build 517, 2026-08-17). The failure is
noise, but it is noise that looks exactly like a broken release.

The fix is a start condition, set on the workflow itself rather than in this
repo, so it is written down here instead:

```
Xcode Cloud → Default → Edit Workflow → Start Conditions → Branch Changes
  Files and Folders: Do not start if all files match → directory "data"
```

Equivalently, on `ciWorkflows/{id}`, `branchStartCondition.filesAndFoldersRule`
= `{mode: "DO_NOT_START_IF_ALL_FILES_MATCH", matchers: [{directory: "data"}]}`.
A push that touches app code still builds, including one that touches app code
AND data — the rule only skips pushes where *every* changed file is under
`data/`. Setting it back to `null` restores the old behaviour.

```sh
# Bump build N → N+1, marketing version X.Y.Z → X.Y.(Z+1)
sed -i '' \
  's/CURRENT_PROJECT_VERSION = N/CURRENT_PROJECT_VERSION = N+1/g;
   s/MARKETING_VERSION = X.Y.Z/MARKETING_VERSION = X.Y.(Z+1)/g' \
  ios/PrayerApp.xcodeproj/project.pbxproj
```

### Widget Extension

`ios/PrayerWidgetExtension/` is an embedded extension target inside the same `.ipa`. Its deployment target is iOS 17.0 (macOS 14 under Catalyst). The Live Activity is a separate target, `ios/MihrabLiveActivity/`, at iOS 16.1. On the Mac it works from macOS 27.3, the first where a Mac app may start one: `scripts/release/catalyst.ts` writes that minimum on it and signs it with the sandbox alone, and leaves it out when the SDK is older (`NO_MAC_ACTIVITIES` in the project compiles its parts out there). A Mac app that should have it is therefore built with Xcode 27.3 or later.

The Widget Extension Bundle (`PrayerWidgetExtension.swift`) is a `WidgetBundle` containing the six home-screen widgets: `PrayerTimesHomeWidget` (also the Lock-Screen accessories), `HijriDateWidget`, `StreakWidget`, `ReadingWidget`, `LogTodayWidget` and `TasbihWidget`.

The Live Activity (`PrayerLiveActivityWidget`, Lock Screen card + Dynamic Island) is in `MihrabLiveActivityBundle`, in its own target. `PrayerLiveActivityAttributes.swift` is a **dual-target member** (main app + `MihrabLiveActivity`) so ActivityKit's type-identity check passes when the app calls `Activity<…>.request(…)` and the extension renders via `ActivityConfiguration<…>`. The files in `ios/Contract/` belong to all three targets (`scripts/add-ios-contract.rb`).

### TestFlight

Three tester pools, configured in App Store Connect → TestFlight:

- **Internal Testers** — Hassan only. Gets every build automatically.
- **Beta Testers** (external, public link) — opt-in via the public TestFlight link. Gets every `main` push.
- **Production Testers** (external, invite-only) — invited explicitly before each App Store submission.

### App Store submission

**Through the API (since 2.42.0).** Once the build is in App Store Connect:

```sh
node --experimental-strip-types --no-warnings scripts/release/main.ts appstore-metadata --create X.Y.Z
./scripts/appstore-submit.py X.Y.Z --dry-run   # the build is VALID, What's New is set and names no other platform
./scripts/appstore-submit.py X.Y.Z             # attach the build, create the review submission, submit
```

The release runs these three itself (§1, "The two stores it submits to
itself"); by hand they are the retry. The first writes the listing and What's
New (the App Store's own note for the versionCode where one is written, else
Play's with every line naming Android left out; ʿ ʾ made apostrophes — Apple
refuses them in What's New, Play does not). The script stops, changing nothing, until
the build has finished processing. The release keeps `AFTER_APPROVAL`: the
version goes on sale when Apple approves it.

By hand, after Xcode Cloud finishes the **Release** workflow:

1. Open App Store Connect → Mihrab → iOS App → App Store tab.
2. Pick the new build (Xcode Cloud uploaded it automatically).
3. Fill in "What's new" (copy from `CHANGELOG.md`).
4. **Submit for Review**.
5. Apple review is typically 24–48 hours.

---

## Crash reports (what the release keeps, and how to read one)

The app sends nothing by itself. When it crashes it writes a report on the device, and the next launch offers to email it to `mihrab@elghamri.se` from the person's own mail app (`ARCHITECTURE.md` §6, "Crash reports"). A report from a release build has a stack made of positions in the Hermes bundle, and native frames outside `com.prayer_times` carry names R8 shortened.

- **At release:** `scripts/release.sh` runs `scripts/keep-release-maps.sh` after the Android builds. It copies each flavor's bundle source map and R8 `mapping.txt`, gzipped, to `release-maps/<versionName>-<versionCode>/` (about 30 MB a release, not in git). They are overwritten in `android/app/build` by the next build, so a release whose maps were not kept cannot have its reports read: keep the folder, and back it up with the keystore.
- **Reading one:** save the email's text and run `node scripts/symbolicate-crash.ts report.txt` (or `pbpaste | node scripts/symbolicate-crash.ts -`). It finds the build from the report's `App:` line, prints the JavaScript stack as files and lines, and passes a native trace through `retrace` where the Android command-line tools are installed.
- **iOS:** the bundle is built by Xcode Cloud and its map is not kept here; a report still names the functions, the screen and what led up to the crash. Native iOS crashes arrive through Xcode's Organizer, not through this.

## Recitation listening — what the stores are told

From the release that switches listening on (docs/quran-recite-build.md
T14). The microphone's audio is processed on the device and is never sent
off it, recorded or stored; nothing is collected.

- **Play Console › App content › Data safety:** no data collected or shared.
  Audio processed only on the device is not "collected" under Play's
  definition; say so in the form's notes if asked: *"Microphone audio is
  processed on the device by a speech model to follow a Qur'an recitation;
  it is never transmitted, recorded or stored."* Permissions list now shows
  `RECORD_AUDIO`.
- **App Store Connect › App Privacy:** Data Not Collected stays true. The
  review notes for the first build with it: *"The microphone is used only
  when the user turns on listening while reciting; audio is processed on the
  device and never leaves it."* `NSMicrophoneUsageDescription` is in
  Info.plist.
- **F-Droid:** `RECORD_AUDIO` appears in the permissions; no anti-feature
  (nothing is sent). ONNX Runtime comes prebuilt from Maven Central (MIT).
  **1.28.0 and no newer** without reading the new AAR: from 1.29.0 it
  carries Microsoft's telemetry (`__tests__/reciteNoTelemetry.test.ts`).
- **iOS builds** (Xcode Cloud included) download ONNX Runtime from
  api.nuget.org during `pod install` (~140 MB, pinned by SHA-256:
  `ios/MihrabOnnxRuntime.podspec`). A release on the Mac then puts the engine
  with only our model's operations in its place, built when the list of them
  has changed (`tools/ort-reduced/build.sh --apple`, about eight minutes).
- **The model** is a download of its own: `data-recite-v2` release assets
  (`model.int8.onnx`, `tokens.txt`, `recite-model.json`, `NOTICE`, from
  `release-maps/recite-v2/`; v1 was step 25,301), published before the release that offers it —
  the app pins every byte (`src/quran/recite/reciteSource.ts`).

## 5. GitHub releases (sideload + binary archive)

Every tag gets a GitHub release with the `github`-flavor APK attached as `Mihrab-vX.Y.Z.apk` (the F-Droid APK up to 2.25.0), so:

- Obtainium users (Android power-user app updater) can subscribe to GitHub Releases and auto-pull every new APK.
- Anyone can sideload a signed build without a store.

It is not byte-comparable with F-Droid's build: F-Droid signs with its own key and builds `arm64-v8a` alone; the GitHub APK carries both ARM ABIs and is signed with the project key. Both are R8-minified (F-Droid's from the release after 2.37.0; `-PfdroidNoR8` builds it without, see `app/build.gradle`). `release.sh` does all of this; the commands below are what it runs.

```sh
gh release create vX.Y.Z \
  --title "vX.Y.Z" \
  --notes "$(awk '/^## \[X.Y.Z\]/,/^## \[/' CHANGELOG.md | sed '$d')" \
  /tmp/Mihrab-vX.Y.Z.apk   # copied from android/app/build/outputs/apk/github/release/app-github-release.apk
```

For beta tags, add `--prerelease`.

---

## 6. End-to-end release

`./scripts/release.sh X.Y.Z` — see §1.

There used to be a thirteen-step checklist here, kept in parallel with the
one in §1. Two copies of the same procedure is how a procedure goes wrong:
by the time it was replaced this one had no Catalyst build, no Homebrew
cask, no signing check and no release notes limit, and still asked for a
`CHANGELOG.md` heading and a `CLAUDE.md` line that nothing reads. Anyone
following it faithfully would have shipped a broken macOS build.

### Preparing the release notes

The only thing you must do by hand before running the script, because it
refuses to start without them:

```sh
# The first code after the shipped one and after every code an internal test
# build spent (android/play-internal-codes.txt); the release tool takes the same.
CODE=$(( $( { grep -o 'versionCode [0-9]*' android/app/build.gradle | head -1 | awk '{print $2}'; grep -Eo '^[0-9]+' android/play-internal-codes.txt; } | sort -n | tail -1) + 1 ))
for l in en-US sv-SE ar; do
  $EDITOR "fastlane/metadata/android/$l/changelogs/$CODE.txt"
done
```

Under 500 **characters** each — `wc -m`, not `wc -c`; Arabic and Swedish
are well under the limit in characters and can be over it in bytes.

These are Play's and F-Droid's: about Android, and naming no other platform
(preflight stops on "iPhone", "Mac" and the rest). When the release has
something for the iPhone alone, write the App Store its own note beside
them, per language, up to 4000 characters and naming no platform but
Apple's:

```sh
for l in en-US sv ar-SA; do
  mkdir -p "fastlane/metadata/ios/$l/changelogs"
  $EDITOR "fastlane/metadata/ios/$l/changelogs/$CODE.txt"
done
```

Without one, the App Store gets Play's note with its Android lines left out.

Then the **in-app notes**, which have no length limit and are what the
"What's new" sheet shows — every user-visible change in the release, not
just the headlines that fit Play's 500 characters:

```sh
for l in en sv ar; do
  $EDITOR "release-notes/$l/$CODE.txt"
done
```

English is required (the script refuses to start without it); Swedish and
Arabic fall back to their Play notes if they are missing. Same format:
one change per line starting with `• `, and a bullet that is for one
platform names it (Android, iPhone, iPad, Mac) so the sheet can group it.

The "What's new" sheet that opens on the first launch after an update,
and again from Settings → About, is built from every
`release-notes/<locale>/<code>.txt` there is, falling back per locale to
`changelogs/<code>.txt` — joined to the version name and the tag date in
`src/polish/releaseNotes.generated.json`, which `release.sh` rebuilds after
stamping the version and commits with the release. The other ten
languages fall back to the English note; add a `release-notes/<locale>/`
folder and the app picks it up. Write for the reader, not the reviewer:
the CHANGELOG.md entry can say what was wrong and why, the note should
say what is different now. Bullets (`•`) and plain paragraphs are the
whole format; `**bold**` is honoured if you ever want a lead-in.

### If something fails partway

- **Before the "Publishing" step** — nothing has left your machine. The
  version bump is in the working tree; `git checkout --` the four stamped
  files and start again.
- **After `main` is pushed but before the tag** — safe to rerun once the
  cause is fixed; the script refuses a tag that already exists rather than
  moving one.
- **After the tag** — do not retag. Fix forward with the next patch
  version. Retagging silently converts the GitHub release to a draft and
  every asset URL starts 404ing, which breaks `brew install` (v2.7.39).

---

## 7. Where the credentials live

| What | Where | Used by |
|---|---|---|
| Android upload key | `android/keystore.properties` (gitignored, in 1Password) | `./gradlew bundlePlayRelease` |
| App Store Connect API key | App Store Connect → Users + Access | Xcode Cloud (configured once in App Store Connect) |
| Apple Developer signing certs | Xcode → Settings → Accounts | Xcode Cloud (automatic) |
| GitHub PAT for `gh release` | `~/.config/gh/hosts.yml` | `gh release create` |
| GitLab PAT for fdroiddata fork pushes | `~/.gitlab-credentials` | `git push origin add-com.prayer_times` (in `~/git/fdroiddata`) |

Nothing sensitive is in this repo; every credential is loaded from gitignored files or from the system keychain.

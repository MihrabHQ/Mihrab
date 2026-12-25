# Maintaining the Windows and Linux app

The desktop app is not a port. It is the same `src/` the phones and the Mac
run — every screen, every prayer-time method, the muṣḥaf — rendered with
react-native-web inside Electron. A feature or fix merged into `main` reaches
Windows and Linux on the next build without anyone touching `desktop/`.

## Who owns what

| Comes from `main` (the app's maintainer) | The desktop maintainer's |
|---|---|
| Features, screens, copy, translations | `desktop/web/shims/` — stand-ins for native modules |
| Prayer-time methods and data | `desktop/web/native/` — the app's NativeModules on the desktop |
| The muṣḥaf, recitations, tafsir | `desktop/electron/` — window, tray, start at login, notifications |
| Release notes, versions (`sync-version.ts` stamps `desktop/package.json`) | `desktop/rspack.config.js`, `desktop/package.json` (packaging) |
| | Bugs that happen only on Windows or Linux |
| | `.github/workflows/desktop.yml` going red |

`src/` is not where desktop fixes go. When the app needs to behave
differently on a desktop, the gate is `isDesktop` (Mac and Windows/Linux) or
`Platform.OS === 'web'` (Windows, Linux and the browser), and that change is a pull
request to `main` like any other.

## The browser, Windows and Linux together

Mihrab Web (mihrabhq.github.io) is the same Rspack build with
`--env web`: `desktop/web/webapp/` swaps a browser bridge in for Electron's
preload, and `IS_WEB_APP` is true. Everything else is shared, so a patch for
one of the three is a patch for all of them:

- Gate on `Platform.OS === 'web'` — browser and Electron alike — by default.
  The muṣḥaf's page height, the fullscreen ✕, the iPad-style reader bar, the
  day pager settling on the day it stops on (`useWebScrollSettle`) and the
  later modal drawn over the earlier one (`shims/modal-portal.js`) are all
  this.
- Gate on `IS_WEB_APP` only for what Electron does not have or does
  natively: the place guessed from the IP, the bookmark nudge, the Web
  Notifications bridge, no sync folder (a browser cannot keep one), skipping
  the release mirror (CORS), and touch paging (`WEB_TOUCH_PAGING`, which
  would take the trackpad's scroll away on a desktop).
- The page comes in pieces, in both builds. The app's large JSON tables and
  the release notes are files under `data/` (`lazy-data-loader.js`,
  `web/lazyData.js` says when each is fetched), and the screens the
  navigators require are chunks (`lazy-screens-loader.js`). Nothing in `src/`
  knows, with one rule: a module must not read a table while it loads, only
  when it is asked something (`const outlines = () => shapes`, not
  `const DATA = shapes`), or every start pays for it.
- Mihrab Web keeps itself for when there is no network (`web/webapp/sw.js`).
  `node scripts/web-check.ts chromium webkit --files <site>/files` opens it in
  real browsers, weighs the first visit, and opens it again with the server
  gone; CI does the same with Firefox too.
- Before pushing, run both: `npx rspack build --mode production --env web` and
  `npm run build` + `node scripts/drive.ts` against Electron.

## Types

`node scripts/ci/desktop-types.mts` has TypeScript read `web/` and
`electron/` (`desktop/tsconfig.json`); preflight and the Desktop workflow run
it. The modules in `web/native/` are held to the definitions the phones' are
built from (`web/native/standsFor.ts`): a call added to one in
`src/native/specs/` fails this build until it is answered here, or named as one
the desktop does not have. A new file here is TypeScript.

## What breaks, and why

The app imports native modules — notifications, audio, storage, sensors —
that have no web build. Each has a stand-in in `web/shims/`, aliased by name
in `rspack.config.js`. When `main`:

- **adds a native module**, the build fails to resolve it → add a shim;
- **changes how it calls one**, the shim may no longer match → update it;
- **adds a native view** (like the muṣḥaf's line view), stand it in so the
  bundle resolves; the app keeps a `<Text>`/JS path for platforms without it;
- **asks for the native animation driver**, the shim already turns it off.

`desktop.yml` builds and launches the app every night (Linux) and before every
release (Windows too), called by `release-checks.yml`. A push does not wait for
it: a change to the app that breaks the desktop still lands on `main`, the red
night is the signal to fix it here, and no release is cut until it is.

## Checking a change

```sh
cd desktop && npm run build
node scripts/drive.ts scripts/steps-onboard.ts --profile /tmp/p   # onboarding → Stockholm → Today
node scripts/drive.ts scripts/steps-tour.ts    --profile /tmp/p   # every tab; fails on any page error
node scripts/drive.ts scripts/steps-mushaf.ts  --profile /tmp/p   # download the muṣḥaf
MIHRAB_SWEEP_PAGES=40 node scripts/drive.ts scripts/steps-sweep.ts --profile /tmp/p   # no line overflows
node scripts/drive.ts scripts/steps-adhan.ts   --profile /tmp/p   # a prayer alert fires with its adhan
node scripts/drive.ts scripts/steps-arabic.ts                     # fresh profile: right-to-left
```

A muṣḥaf line must never lose a word: `steps-sweep.ts` reports any line
whose text is wider than its box, and the answer is zero.

Listening (Recite) has its own two checks, each playing a recitation into a
fake microphone (a WAV of al-Mulk 1–5, any sample rate; the model from the
`data-recite-v1` release):

```sh
node scripts/recite-web.ts --model <dir with model.int8.onnx> --audio mulk-1-5.wav   # Chromium: ≥ 90 % of the words heard
MIHRAB_CHROMIUM_ARGS="--use-fake-ui-for-media-stream --use-fake-device-for-media-stream \
  --use-file-for-fake-audio-capture=$PWD/mulk-1-5.wav \
  --disable-features=AudioServiceOutOfProcess,AudioServiceSandbox" \
  node scripts/drive.ts scripts/steps-recite.ts --profile /tmp/p              # the app: download, then follow
```

`recite-web.ts --parity a,b,c` instead compares the worker's
log-probabilities for given windows with the Python reference's
(`tools/recite-t0/plain_ort.py`). The engine is `web/shims/recite.js` (the
microphone, resampling, the ring and hops of `MihrabReciteModule.kt`) and
`web/shims/reciteWorker.js` (`src/quran/recite/fbank.ts` and
onnxruntime-web). Mihrab Web carries the model (`scripts/build-web.ts`); the
desktop downloads it.

## Releases

Nothing to do per release. A `v*` tag builds Windows and Linux (x64 and
arm64), launches both, and — while the repository variable
`DESKTOP_RELEASE` is `true` — attaches the six installers to the release.
See `docs/DISTRIBUTION.md`.

# Contributing to Mihrab

Thanks for your interest. Mihrab is a privacy-respecting, FOSS-friendly prayer-times app. Contributions are welcome but the bar is high — the app is opened in moments of intention and should reward that with calm, not noise.

By taking part you agree to uphold our [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

Read these in order. Later items assume earlier.

0. **[AGENTS.md](AGENTS.md)** — the short list of what must not be forgotten, for people and AI agents alike: what comes first, the hard rules, and the checks to run before you are done.
1. **[ARCHITECTURE.md](ARCHITECTURE.md)** — the technical reference: architecture, stack, source layout, native modules, and the patterns that keep prayer data correct. Read it first.
2. **[docs/design/principles.md](docs/design/principles.md)** — the five design principles. Every visual decision routes through these.
3. **[docs/DISTRIBUTION.md](docs/DISTRIBUTION.md)** — how releases reach the App Store, Play Store, F-Droid, GitHub Releases (the APK source Obtainium and OpenAPK pull from), and Homebrew (macOS). Skip if you're not touching the release pipeline.
4. **[IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md)** — the numbered task list every commit references. If your change overlaps with a planned task, mention the number in your PR description.

## Hard rules

These are **non-negotiable**. The `reviewer` subagent in `.claude/agents/reviewer.md` enforces them mechanically.

### Privacy

- **No analytics, no trackers, no telemetry. Ever.**
- Location coordinates are PII. They live in encrypted storage, never plain AsyncStorage (task #16).
- The HTTP `User-Agent` never includes device-identifying information.

### F-Droid compatibility

- The app ships in two flavors: `fdroid` (no Google Play Services) and `play`. Neither has in-app purchases — the tip jar and its billing dependency were removed.
- **Every new dependency must be FOSS-compatible.** Anything that transitively pulls Google Play Services or proprietary code breaks the F-Droid build.
- Bundled fonts, icon libraries, and any other assets must be OFL / MIT / Apache-2.0 or similar.

### Internationalization

- The app ships in 13 locales: `en sv ar bn de es fr hi id ru tr ur zh`.
- **All 13 must stay in parity.** Adding a translation key requires editing all 13 files in `src/i18n/locales/`. The `PreToolUse` hook reminds you. The `/locale-add KEY EN_VALUE` slash command scaffolds the new key in all 13 at once.
- Religious terminology follows the canonical table in `.claude/agents/locale-translator.md`.

### Design system

- **No raw hex codes** outside `src/theme/tokens.ts`.
- **No magic spacing/radius numbers** — every padding/margin/radius is a token.
- **Every `Text` uses a type token** — no raw `fontSize` in `StyleSheet.create`.
- **Every animation uses motion tokens AND has a Reduce Motion fallback.**
- **No raw `<Pressable>` / `<Modal>` in screens** — use the wrappers in `src/components/ui/`.

### Accessibility

- **Every interactive element has `accessibilityLabel` AND `accessibilityRole`.**
- **Use `paddingStart/End` and `marginStart/End`, never `Left/Right`.** Arabic and Urdu break otherwise.
- **Hit targets ≥ 44pt.**
- **Live regions on dynamic content** (countdown, status updates).

### Architecture

- **Never use raw `(0, 0)` coordinates.** This sends prayer times for the coast of Ghana. Always check `!= null` and show a loading state.
- **Never bypass `_writeMutex` in `src/prayer/prayerStorage.ts`.** All cache writes serialize through it; bypassing causes intermittent data loss.
- **Every network provider response goes through `validateTimings()`.** Local adhan (on-device math) is the only exempt path.
- **Re-check exact-alarm permission immediately before scheduling**, not just at boot.
- **Schema migrations are additive only.** Removing or repurposing fields in `prayerapp.settings.v1` breaks upgraders.
- **A compiled component reads nothing that changes behind React's back.** The React Compiler memoises the folders listed in `babel.reactCompiler.js` and keeps a component's output until its props, state or hook results change. A read of the clock (`Date.now()`, `new Date()`), of a module-level value or cache that is written to, or of a live singleton (`i18n.language`, `Dimensions.get`) while rendering — directly or through a helper — goes stale without an error. Take the render's clock from `useRenderClock()` and hand it on as an argument, subscribe (`useFontScale()`), or put `'use no memo';` at the top of the component with a line saying what it reads. `node tools/compiler-impure.ts` lists the reads (the test `reactCompilerScope` fails on one); `node tools/compiler-report.ts` says what is compiled and what is left as written, and why. `node tools/compiler-differential.ts` (part of `npm run preflight`) is the same rule held by what is drawn: every render test is run compiled and as written, and must draw the same — so **a new screen goes on the tour** (`__tests__/compiledScreensTour.test.tsx`; a test fails until it is), and a failure there is fixed in the component, not in the tool. Three things ask for a deliberate step, and the failing test names it: a cache on the reviewed-as-pure list was edited (`node tools/compiler-pure-caches.ts --update` after reading the change), the set of components left as written changed or the compiler was upgraded (`node tools/compiler-report.ts --update` after looking), and a release (`node tools/compiler-soak.ts`: a week on a phone first).

### Religious content

- **Every dua, ayah, or Islamic event must have a `source` field.** Religious content needs attribution.
- **Bundled Quran text must match the Tanzil canonical source.** No silent edits.

### Commits

- **No `Co-Authored-By` or AI-tool attribution lines.** History was cleaned; keep it clean.
- One concise commit per logical change.
- Reference the task number from `IMPROVEMENT_ROADMAP.md` when the change implements one (e.g. `task #128: …`).

## Workflow

1. Pick a task from `IMPROVEMENT_ROADMAP.md` (or open an issue first to discuss). Mention the task number in your PR description.
2. Run the relevant `.claude/commands/*` slash commands before pushing — `/locale-audit`, `/a11y-scan`, `/tokens-audit` are the common ones; `/design-qa` for visual changes; `/provider-snapshot --ramadan` for prayer-time work that may touch Imsak handling.
3. Add tests under `__tests__/`. Use `/test-related <file>` to run only the relevant tests.
4. Bump versions only as part of a release (see **[docs/DISTRIBUTION.md](docs/DISTRIBUTION.md)** for the per-channel flow).

## Tools that help you

- **Slash commands** — `.claude/commands/*.md`.
- **Subagents** — `.claude/agents/`. The `designer` subagent is the source of truth for visual decisions; the `reviewer` subagent is your pre-merge gate; `locale-translator` handles religious-terminology translation; `provider-doctor` diagnoses scraper / API drift on the prayer-time sources (the network providers and the Morocco and Algeria datasets).
- **Hooks** — `.claude/hooks/`. Run automatically on edit, prompt submit, and session end.

## Reporting bugs

- **Security issues** — read [SECURITY.md](SECURITY.md) first; do not file public issues.
- **Anything else** — open a GitHub issue with the device + OS version + build number (`com.prayer_times` → About → Build).

## Licensing of contributions

By opening a pull request you agree that your contribution is licensed under
**AGPL-3.0-or-later**, the same terms as the rest of the project. No copyright
assignment is asked for — you keep ownership of what you write.

The project name and icon are handled separately; see
[TRADEMARK.md](TRADEMARK.md).

## When in doubt

Choose the calmer, quieter option. The app shouldn't shout.

## Android's own tests

`npm run test:android` runs the Kotlin and the alerts' engine against Android's
own classes on this machine (Robolectric; `android/app/src/test`,
`android/alerts/src/test`), on the oldest Android the app installs on and on
the newest: an alarm that is set, survives a restart and fires; the silence at
prayer time; the full-screen adhan; the watch's messages. A rule about what
that code *does* belongs there. A Jest test that reads Kotlin as text is for
what must not change in the source itself, such as a class's name.

## The Swift's own tests

`scripts/contract-test-native.sh swift` compiles what of the iPhone's code
needs no phone and asks it questions: the payload readers, the recitation
features, which alerts are registered, and the widgets' timelines
(`contract-tests/swift-widgets`: the whole extension, built as the Mac's).
`ios/CompassTests/run.sh` and, on a Mac with its sound,
`contract-tests/swift-player/run.sh` are two more. CI runs on Linux what needs
no Apple framework (`swift-linux`), and all of it in the iOS build's job. As with Kotlin: what the
code *does* belongs there, not in a Jest test that reads Swift as text.

## A test that draws something

`jest/render.tsx`: `renderApp(<Page />, { settings })` puts the app's own
settings, language and theme around the piece, and `screen` finds things by
text, role and label, as a reader or a screen reader does. Mock only what is
outside the app. A control the test cannot find by its role is one a screen
reader cannot find either. Where a test is about a component and not
about the page (what it was handed, how often it rendered), `jest/tree.tsx`
gives the tree with the components in it, from the same renderer.

## Scripts

Every script is TypeScript, and Node (22.18 or later) runs it as it is: types
are erased, not compiled, so no enums and no namespaces, a type is imported
with `import type`, and a file of ours is imported with its `.ts`.
`npm run typecheck` reads them all (`scripts/tsconfig.json`). Jest runs them
as CommonJS, and `jest/importMeta.js` gives them their `import.meta` there. The
one JavaScript file, `scripts/copy/figures.mjs`, is a copy of mihrab-methods'.

## Keys of the texts

`t()` takes only keys that are in `src/i18n/locales/en.json`: a misspelled one
stops `npm run typecheck`. A table of texts holds `TextKey`s; a key built from
an id goes through `keyUnder('hadith.set', id, 'title')`
(`src/i18n/textKey.ts`).

## The Python tools

Everything in Python here makes files or checks them; none of it is in the
app. What it needs is in `pyproject.toml`, by kind of work, and locked in
`uv.lock`: `uv run --group fonts python garmin/tools/facefont.py`, `uv run
--group lint ruff check` (CI runs the last). A generator run from the lock
writes the files that are committed, byte for byte; when one does not, the
difference is looked at before it is committed.

## Linting

- **JavaScript and TypeScript: oxlint** (`.oxlintrc.json`, `npm run
  lint:errors`; half a second for the whole repository). ESLint is left with
  the React Compiler's own rules, as warnings, in the editor and in `npm run
  lint`. `__tests__/lintRules.test.ts` shows each rule something it must refuse.
- **Imports point one way**, from screens to components to logic:
  `__tests__/importDirections.test.ts`, with the old exceptions by name.
- **Kotlin: detekt**, for mistakes only (`android/config/detekt.yml`; CI runs
  it). Neither Kotlin nor Swift has a formatter yet: putting one in rewrites
  every native file at once, so it waits for a moment when no other branch
  with native code is open.

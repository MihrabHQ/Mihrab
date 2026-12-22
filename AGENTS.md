# AGENTS.md — read this before you change anything

For everyone who works in this repository: Claude and other AI agents,
contributors, and the maintainer on a tired evening. It is short on purpose.
The deep material lives in [ARCHITECTURE.md](ARCHITECTURE.md),
[CONTRIBUTING.md](CONTRIBUTING.md) and
[scripts/copy/README.md](scripts/copy/README.md); this file is what must not
be forgotten.

## 1. What comes first

1. **Prayer times stay correct and available.** A wrong minute at Maghrib is
   the worst bug this app can have. Nothing ships that changes a time without
   a test that pins the new time and a reason it is right.
2. **What the app, the site and the listings say is true.** Every claim about
   accuracy or privacy has to be backed by the code, and is checked by a test
   (§4).
3. Everything else — features, polish, speed.

When two of these pull against each other, the lower number wins. When you are
unsure whether a change touches 1 or 2, assume it does.

## 2. Hard rules

- **Straight to `main`.** Commit and push to `main`; no pull request, unless
  there is a reason to hold the change back (it waits on the maintainer's
  decision, a release is being cut, it comes from outside) — then a branch and
  a PR. Before pushing, the checks pass locally (`tsc`, the full `jest`, and a
  native build where native code changed); after it, watch CI on `main`
  (test, Android, iOS simulator, Mac Catalyst) and fix or revert a red job at
  once.
- **Commits are authored by the maintainer alone.** No `Co-Authored-By`, no
  session links, no "Generated with …" lines — in commits or in PR bodies.
- **Never** run `git checkout -- .` or `git stash` on a working tree that is
  not yours; never commit `desktop/build` or `desktop/dist` (build output);
  never commit secrets, keystores or `.env` files.
- **The browser, Windows and Linux are one target.** Mihrab Web (the
  browser) and the Windows/Linux app are the same react-native-web build of
  `src/`. A fix for one is made for all three unless it is about something
  only one of them has: gate it on `Platform.OS === 'web'` (browser and
  Electron), and reach for `IS_WEB_APP` (browser only) only for what Electron
  lacks or does natively — the IP place guess, the bookmark nudge, browser
  notifications, no folder sync, touch paging. Check a change in both the
  web build and the Electron build before pushing (`desktop/MAINTAINING.md`).
- `unset NODE_ENV` before `npm ci` / `npm run` (a production `NODE_ENV`
  skips the dev tools and the tests run against nothing).
- **Releases** go through `scripts/release.sh` only, and only when asked: no
  store submission, no tag, no version bump on your own initiative. Small
  changes wait for a bigger release. Start it inside `screen` (or a
  terminal), never `nohup … &` from a command runner: it dies with that
  shell, and refuses to start there. A version still waiting for review on
  either store is replaced by the new one on its own
  (`docs/DISTRIBUTION.md` §1).
- **On a real device**, install over the existing app with
  `adb install -r --user 0`; never uninstall it (that deletes the user's
  journal). Never run a test build against real app data on a Mac — use a
  separate bundle id and `CFFIXED_USER_HOME`.
- **No analytics, trackers, telemetry or ads. Ever.** No new network host
  without §4.
- 13 locales in parity; no raw colours outside `src/theme/tokens.ts`
  (CONTRIBUTING.md has the rest).

## 3. Prayer times: the invariants

- **The computed methods** — every authority in `CORRECTION_AUTHORITIES`
  (`src/providers/swedenCorrections.ts`): Sweden, Diyanet, Morocco, Algeria,
  Indonesia, Egypt, the Gulf states, Saudi Arabia, Norway, the Maldives and
  the rest — are developed and certified in
  [mihrab-methods](https://github.com/MihrabHQ/mihrab-methods): a method is
  used only at **0 times off** its authority's published timetable. The app
  carries copies (`src/providers/*Method.ts`, `src/providers/data/`). Change a
  method there first, certify it, raise its revision, then copy it here with
  the same revision in `src/providers/methodRevisions.ts`. Bringing in a new
  authority is §10.
- **A table printed again every year** (Bulgaria's, the Maldives') is the
  table in every year: its correction list repeats (`REPEATS` in
  `src/providers/swedenCorrections.ts`, by day of the year or by month and
  day, as mihrab-methods does) and `methodCurrency` calls it current from the
  first year checked. Every other list covers only its own dates; past them
  the app says so and computes the method alone until the feed brings a
  newer list.
- **The live feed.** At run time the app reads mihrab-methods' `main`:
  `certification.json` and `data/corrections/<authority>.json`. Their shape
  is a contract with every installed app: add fields, never rename or remove
  one (`schemas/` in mihrab-methods; `methodCurrency.ts` here).
- **Method packs.** A revision newer than this build's can reach an
  installed app as a pack published by mihrab-methods (the contract is its
  page on packs, under its docs): signed, tested on the device, used only
  with the correction list of its own revision, at its listed places, where
  the reader allows it (`src/providers/methodPacks.ts`,
  `src/providers/methodPackUse.ts`, `src/providers/methodPackCompute.ts`).
  The build's own method is never removed. An authority computes with a
  pack only if it is in `PACK_ASR`, and it is there only while
  `__tests__/methodPackEquivalence.test.ts` (asked for by name, with
  `MIHRAB_PACKS_DIR`; its header says when) finds no difference between the pack of
  this build's revision and the build's method at every listed place.
  Never widen what a pack may do, or skip one of its checks, to make a pack
  load.
- **The authorities' Hijri calendars** are mihrab-methods' too: `hijri.json`
  on its `main`, bundled as `src/providers/data/hijriCalendars.json` by
  `scripts/sync-methods.js` (never edited by hand) and fetched like the
  rest of the feed (`src/hijri/feedCalendars.ts`, `feed.ts`). Its reader,
  `src/hijri/feedReader.ts`, is a copy of mihrab-methods' reader of that file
  made by the same script: never edit it, and never parse the feed anywhere
  else. An installed app reads that file for years, so the reader ignores
  what it does not know; do not make the app need a field the reader
  treats as optional. A month there is one the authority printed or
  announced. Only a calendar the feed marks `basis: sighting`, and that
  says whose announcements it gives (`announces`), may stand for an
  announcement of Ramadan or Shawwal: a calendar calculated ahead, Umm
  al-Qura's included, can be overruled by the sighting, and taking it for
  one would give a reader the wrong first fast without asking.
- **Don't change a default** (provider, calculation method, high-latitude
  rule, the riwayah fallback) without a test and a note in the PR on who is
  affected.
- **The riwayah on screen** is `resolveRiwayah(prefs.riwayah)`, never the raw
  preference (`__tests__/ayahSheetFollowsShownRiwayah.test.ts`).
- Time zones: use `zoneClock.ts`; never parse an offset from
  `timeZoneName` strings, and never rely on Node's own zone data in a test.

## 4. Claims must match the code

- **Accuracy figures** come only from `data/methods/certification.json`
  (synced from mihrab-methods) through the generators — never typed by hand:
  `node scripts/copy/sync-certification.js ../mihrab-methods`, then
  `node scripts/build-site.js` and `node scripts/build-copy.js`. This also
  happens by itself: every release syncs from mihrab-methods' `main`
  (`scripts/release.sh`), and `.github/workflows/accuracy-figures.yml` checks
  daily and opens an "Accuracy figures" pull request when a figure changed.
  It merges by itself once CI is green when nothing the figures claim got
  worse (`scripts/copy/figures-guard.js`: every authority still certified,
  no time off, no authority, place, check or dated span lost, only generated
  files touched); otherwise it waits, with the reasons at its top — review
  the numbers, then merge. Wording:
  "matches the published timetable of …", never "official"; no "the only"
  or "the first"; Mihrab is independent and not affiliated with any
  authority. Full rules: [scripts/copy/README.md](scripts/copy/README.md).
- **Privacy.** Every host the code names must be listed in
  [PRIVACY_POLICY.md](PRIVACY_POLICY.md) (`__tests__/networkHosts.test.ts`
  fails otherwise). If a change alters what is sent, or when, update in the
  same PR: the policy (English and Swedish), the site's privacy section
  (`docs/index.html`, `docs/sv/index.html`, `scripts/site/strings.json`),
  and the store paragraph (`scripts/copy/store/`).
- The website ships **no JavaScript, no webfonts, no third-party
  requests**. Generated content is written into the HTML at build time.
- **The calculation methods are copies, and a script makes them.**
  `src/providers/<x>Method.ts`, the correction lists and the place lists
  under `src/providers/data/` come from mihrab-methods through
  `node scripts/sync-methods.js ../mihrab-methods` — never edit one by hand:
  change the method there (its revision, its ports), then run the script
  here. `npm run preflight` runs it with `--check` and fails when a copy
  is not what mihrab-methods has.
- **Hadith: only what passes [docs/hadith-policy.md](docs/hadith-policy.md).**
  A hadith is served only when a named grader calls it ṣaḥīḥ or ḥasan and
  no grader the app cites calls it weak (al-Bukhārī and Muslim whole, on
  the standing of the collections). Weak, disputed or ungraded is left
  out; the app grades nothing itself and shows each grade as its source
  words it. No new set, book, language or source of hadith outside that
  rule, and no change to the rule without the maintainer's decision —
  made on that page first (`src/hadith/grade.ts`,
  `src/hadith/bookGrades.ts`, `scripts/hadith/book-grades.js`).

## 5. Before you say you are done

Run, and report what you ran:

```sh
npm run preflight        # tsc, lint (errors), the site and copy checks, the whole jest suite,
                         # and the render tests compiled against as written (CONTRIBUTING.md)
```

Then:

- [ ] The report (and the PR, when there is one) says what changed for the
      user, what was **not** verified, and anything the maintainer must decide.
- [ ] A user-visible change has a line in `CHANGELOG.md` under Unreleased.
- [ ] Text in a language you do not read natively is marked for native
      review (in the PR, and `data-review="native"` on a page).
- [ ] CI is green on every job on `main` after the push (before merge, for a PR).

If a check fails for a reason outside your change (a flaky native build, a
missing patch in `node_modules`), say so plainly in the PR; do not skip it or
weaken the test.

## 6. Where things are

| What | Where |
|---|---|
| Prayer providers, methods, correction lists | `src/providers/` |
| Which source a place gets ("Automatic") | `src/settings/effectiveProvider.ts`, `src/settings/regionalProviders.ts` |
| Method currency and the live feed | `src/providers/methodCurrency.ts`, `src/config/datasets.ts` |
| Quran reader | `src/quran/` |
| Hadith: the texts, the grades, what is served | `src/hadith/`, `scripts/hadith/`, [docs/hadith-policy.md](docs/hadith-policy.md) |
| Website (static) | `docs/`, generated by `scripts/build-site.js` from `scripts/site/strings.json` |
| Store listings | `fastlane/metadata/`, generated by `scripts/build-copy.js` from `scripts/copy/store/` |
| Store pictures | `fastlane/metadata/android/*/images/`, written by `branding/tools/panels/publish.py`. F-Droid never deletes a screenshot and shows a folder sorted by file name: the names are fixed slots, so never rename or drop one, and reorder the panels instead ([docs/DISTRIBUTION.md](docs/DISTRIBUTION.md) §3, "Listing copy") |
| Release | `scripts/release.sh`, `docs/DISTRIBUTION.md` |

## 7. Scheduled jobs and monitoring

- The scheduled workflows here (`national-tables`, `namazvakti-*`,
  `hijri-*`, `compat-feed`) write files installed apps download from `main`
  (`src/config/datasets.ts`). They stay in this repository, and those paths
  never move or change shape.
- Checks that only watch — the app's methods against the authorities'
  tables (`tools/verify-methods`), every source live (`tools/api-health`) —
  run daily in the maintainer's private monitoring repository, which also
  keeps the status board for every job in this repository and in
  mihrab-methods. A failing or stalled job opens an assigned issue there.
- A new scheduled workflow here must be added to that board: say so in the
  PR, for the maintainer to do.
- Every job of a scheduled workflow begins `if: github.repository ==
  'MihrabHQ/Mihrab'`: a copy of this repository runs its schedules too, and
  they fetch and publish under this project's name and address
  (`__tests__/scheduledWorkflowsStayHome.test.ts`).

## 8. The iPhone vertical bar (iPhone Duo, iOS 27.1)

Some iPhones keep a system bar down one side of the screen. Everything the app
does about it hangs off one value, `useVerticalBar()` (`src/native/VerticalBar.ts`):
the bar's side, width and where the clock above it ends — and **null on every
other device**: Android, the iPad and the Mac never read it, and an iPhone
without the bar reads null. So:

- **Duo-only means behind the bar.** A change for the bar is written as
  `vbar ? <new> : <exactly what was there>`. Never retune a shared value
  (a padding, a font size, a column width) for the Duo; branch on the bar.
  `__tests__/verticalBarIsDuoOnly.test.ts` holds the device gate and the
  null-bar results of the shared helpers.
- **New screens are covered by default.** The navigators pad every tab and
  every pushed screen clear of the bar (`MainTabs`, `RootNavigator`
  `screenLayout`); only Today and the muṣḥaf opt out and handle it
  themselves. A new screen needs nothing unless it draws edge to edge, or
  positions things absolutely against the window's sides.
- **Edge to edge, take the bar's side only.** `Math.max(insets.left,
  insets.right)` on both sides (keeping a page centred past a cutout) costs
  the bar's width twice beside it — use `useVerticalBarInsets()` or the bar's
  side. The bar is on a physical side: mark `paddingLeft`/`Right` and
  `left`/`right` with `// rtl-safe: the vertical bar is on a physical side`.
- **Buttons go in the column, not over it.** Tabs: `VerticalTabBar`. A page's
  own buttons: `setVerticalBarActions` (Today's location and Qibla). A pushed
  screen with a header of its own draws its column itself (the muṣḥaf).
- **Check it on the Duo.** Any change to Today, the tab bar, the reader, its
  sheets, the month table or the walkthrough is looked at on the iPhone Duo
  simulator (iOS 27.1) as well, and the PR says so — or says it was not.

## 9. Minimal's pager — the rules that keep regressing

The swipe between tabs under Minimal (`src/navigation/minimalPager.ts`,
`MinimalSwipe.tsx`, `MinimalTabBar.tsx`, `MinimalScreens.tsx`) has broken
the same ways several times, each time by fixing one of these and undoing
another. Read "A SWIPE'S TURN" in `minimalPager.ts` before touching it.

- **The navigator hears of a swipe's turn when its slide has landed**
  (`holdPendingTurn` → `flushPendingTurn`), never at the release. A tab
  change renders, runs the new page's focus effects and moves the reach —
  UI-thread layout in the frames the slide is drawn in, felt as the page
  slowing mid-swipe.
- **A second swipe straight after the first is the page on show's**:
  its handler is on a view that is the whole screen and does not move
  (the page moves inside it), the turn stays held through a takeover, and
  the turn, the settle and the finger live in `minimalPager.ts`, not in
  one page's refs. Never give the scenes touches the navigator took away
  (`MinimalScreens` keeps its `pointerEvents`): each scene is the whole
  screen, and one that takes touches lies over every page before it.
- **Direction is the app's** (`useLayoutRtl`), never `I18nManager.isRTL`.
- **Only the pages in reach are laid out** (the one on show and its
  neighbours; the rest `display: none`). Keeping all six laid out was
  tried and measured on a 120 Hz phone: the renderer walks the whole tree
  every frame, and a swipe's frames went from 6 ms to 10–11 ms, with
  frames missed. The note at the top of `MinimalSwipe.tsx` has the numbers.
- **Nothing under a finger goes through JavaScript**: the pages' swipe,
  the drag up on Today and the drag down on its sheet are each a native
  `Animated.event`; JS hears at the lift.

`__tests__/minimalPagerTurn.test.ts` holds these. A change to the pager is
tried on a device: a slow swipe, a fast flick, two swipes in quick
succession, a dot tap and a hold, in English and with the app in Arabic.

## 10. Bringing a new authority in from mihrab-methods

An authority certified there (revision 1, its places and correction list on
`main`) becomes a source here in one commit. Every step below was needed
the last time (`__tests__/saudiNorwayMaldives.test.ts` and the commit that
added it are the worked example); a step missed is a type error, a red
test, or a reader left on the old times.

1. **The copies.** Add the method to `METHODS` and its place list to
   `PLACES` in `scripts/sync-methods.js`, and the authority to
   `scripts/build-corrections-summaries.js`. The sync only writes lists that
   already exist here: create the place and correction files under
   `src/providers/data/` empty first, then run both scripts. Never edit a
   copy.
2. **The list and the record.** `src/providers/swedenCorrections.ts` (the
   type, `CORRECTION_AUTHORITIES`, `BUNDLED`; `REPEATS` for a reprinted
   table), `src/providers/methodRevisions.ts`, and `methodAuthorityFor` in
   `src/providers/methodCurrency.ts`.
3. **The source itself.** `src/providers/<x>Timetable.ts` (the next free
   local method id, the place's clock, which point a reader gets), a region
   helper under `src/utils/` that the routing can ask without loading the
   calculation, and the method's branch in `src/providers/localAdhan.ts`.
4. **The routing.** `src/settings/types.ts`,
   `src/settings/regionalProviders.ts`, `src/settings/providersCatalog.ts`,
   `src/settings/providerUi.ts` (the method list is hidden; the Hanafi Asr
   switch too where the authority has one Asr), `src/prayer/prayerStorage.ts`
   (two places), `src/providers/fetchPrayerTimes.ts`,
   `src/screens/home/DataStatsPanel.tsx`. And whether a method pack may
   stand in for it: `PACK_ASR` in `src/providers/methodPackUse.ts` and
   `PACK_AUTHORITY` in `localAdhan.ts`, with its source in
   `__tests__/methodPackEquivalence.test.ts` — or leave it out, and say
   why at the head of `methodPackUse.ts`.
5. **What is said.** The name and description in all 13 files under
   `src/i18n/locales/`; `scripts/copy/site.js` (English and Swedish); then
   the figures (§4: sync-certification, build-site, build-copy);
   `PRIVACY_POLICY.md`'s list of on-device sources;
   `docs/prayer-times-sources.md`; a `CHANGELOG.md` line that says who is
   affected and what moves for them.
6. **The tests that pinned the old behaviour** there:
   `__tests__/regionalProviders.test.ts`, `__tests__/routingMatrix.test.ts`
   (`OWN_SOURCE`), `__tests__/nationalMethodRouting.test.ts`,
   `__tests__/automaticAsksByNumber.test.ts`,
   `__tests__/scenarios/freshInstallOffline.test.ts`.
7. **Hold it to the library at every listed place, not a sample.** Before
   committing, compare the source's times with mihrab-methods'
   `timesFor(place, date)` at each place's own point across the years its
   list covers; keep a handful of those minutes as the permanent test. This
   is what finds a place the app's outline of the country leaves out (the
   outer islands of Norway, two Saudi towns on the Yemeni border), which
   then silently gets another source. Check the neighbours stay out too.

## 11. Trying a build, and getting one to the maintainer's phone

- **The Android emulators** (`emulator -list-avds`; arm64, so build with
  `-PreactNativeArchitectures=arm64-v8a`) carry three installs: release,
  beta and debug. Start the one you mean by its component
  (`com.prayer_times.debug/com.prayer_times.MainActivity`), and check which
  is in front before tapping: taps meant for one have landed in another. A
  debug build older than the JavaScript shows a red "TurboModule … called
  with N arguments" screen: rebuild it (`installFdroidDebug`), do not work
  round it. The emulator's GPS often ignores `geo fix`; set the place in
  the app, Location › Manual, by coordinates.
- **The maintainer's phone** takes its builds from Play's internal testing
  track: `node scripts/play-release.js internal` builds the tree, uploads it
  with the next free build number and records the number in
  `android/play-internal-codes.txt` — commit that file. Only when asked; a
  503 from Play before the build is Play's, try again.
- **A release** (`scripts/release.sh`, only when asked): write the notes
  from what changed since the last tag (`git diff vX.Y.Z..HEAD --
  CHANGELOG.md`), not from the whole Unreleased section, which is not cut
  per release; run `--dry-run` first; write the lesson in
  `docs/release-log.md` in the same sitting. `ios/Podfile.lock` and
  `ios/PrayerApp/PrivacyInfo.xcprivacy` are kept modified and uncommitted by
  the maintainer; the cut needs a clean tree, so ask before setting them
  aside, and put them back exactly.

# App Store screenshot guide — Mihrab

The app store wants 6.9″ (iPhone 16/17 Pro Max) and optionally 6.5″ shots. The iPhone 17 Pro Max simulator is already booted — every Cmd+S inside the simulator window saves a PNG to your desktop at the device's native resolution (1320×2868), which is exactly what App Store Connect expects for the 6.9″ slot.

You only need 3 screenshots minimum and can submit up to 10 per device class. I'd ship six — they tell a complete story without being filler.

## The 2.40 retake (2026-11-28) — READ THIS ONE FIRST

**The store images are built by `branding/tools/panels/`, not by
`build_store.py`.** Everything below this section describes older passes and
is kept for the device recipes in it; do not run `build_store.py` — it
overwrites the published images with the old plain panels.

```sh
sh branding/tools/artwork.sh                                              # once: the pictures' own repository, linked into branding/
python3 branding/tools/panels/prep_raw.py <device> <name> <capture.png>   # a capture into branding/store-raw/<device>/
node branding/tools/panels/build.mjs <set> --lang=all                     # sets/<set>.mjs -> branding/store-panels/<set>/<lang>/
SHOWCASE=1 node branding/tools/panels/build.mjs showcase                  # and 2, 3: the every-device pictures
python3 branding/tools/panels/publish.py                                  # fastlane, store-upload, README, the site
node scripts/build-site.js
python3 branding/tools/verify_store.py                                    # must print ALL STORE ASSETS PASS
```

Play's listing images go up through the API, when Hassan says so:
`node branding/tools/panels/play_upload.mjs list` shows what each of the
thirteen listings holds (read-only), `… upload` replaces the phone, 7-inch
and 10-inch screenshots and the feature graphic from `store-panels` and
commits the edit — about half an hour for all languages. The key is where
`docs/DISTRIBUTION.md` §3 says. The App Store's header and search-results pictures go up by
`branding/tools/panels/asc_creatives.ts` (`list`, `replace`): they live in
the asset library, not in screenshot sets. Keep their content in the middle
~70% of the width, as the sets do: the store crops the sides on some
devices. App Store screenshots cannot be changed
while a version is waiting for review; the Microsoft Store and the
Chromebook set are uploaded by hand from `branding/store-upload/`.

`store-raw`, `store-panels` and the older sets are in the private MihrabHQ/mihrab-artwork,
and what these tools write there is committed there. Only `store-panels/<set>/en` is in git; the other languages are built when
needed and `publish.py` copies whatever is built. The README and the site
show the Play phone panels by position (`PHONE_PANELS` in
`scripts/build-site.js`, the alt text in `README.md`): change both when the
order changes, and bump `SHOT_V`.

**The recite retake (2026-12-07).** A `recite` panel in `_phone.mjs`
(`listen-memory` in front of `listen-mushaf`), fourth on Play and the App
Store, where `remember` made room on both (Play takes eight, Apple ten).
Retaken on both phones: `mushaf` (tajweed colours on, a recitation playing
so a word is lit: `mihrab://read/67?initialPage=562&playFromAyah=3`),
`hifz` and `quran-recommended`; new: `listen-mushaf`, `listen-memory`,
`listen-verses`, `verse-by-verse`, `word-by-word` (the last three are in
no panel yet). Listening was driven by the debug feed (a recitation file
in place of the microphone, with 0.9 s between ayahs), on debug builds
with `LogBox.ignoreAllLogs(true)` put at the top of `index.js` for the
session and taken out again. `appstore-header` and `appstore-search` show
`hifz` and were rebuilt.

F-Droid's en-US phone listing serves thirteen names, not nine: `2_quran`,
`3_duas`, `4_tasbih` and `5_fasting` from before 2.36 were never deleted.
Rather than ask an admin to remove them, `sets/fdroid-en.mjs` builds
thirteen English panels and `publish.py` writes them under those thirteen
names, so every picture F-Droid shows is a current one. Build it with
`node branding/tools/panels/build.mjs fdroid-en` before `publish.py`; the
other languages keep their nine.

**F-Droid's order is the file names' order** (fdroidserver sorts the
paths), so the order of the panels in a set is the order on the listing and
the names are only slots. To move a picture, move its panel in
`sets/fdroid-en.mjs` (English) or `sets/play-phone.mjs` (the rest); never
rename a file. After `publish.py`, `python3 branding/tools/fdroid_served.py`
shows what F-Droid serves now against the folders, and `verify_store.py`
compares every published picture with the panel of its position. The rules
are in `docs/DISTRIBUTION.md` §3, "Listing copy".

**What 2.40.0 made stale** was every capture showing Today or the tab bar
(five tabs with Hadith; Settings behind a cog): `home-sunset`, `home-night`,
`minimal-dawn`, `log`, `tasbih`, `quran-recommended` on the phones, `home`
and `log` on the tablets, `home` on the fold and the desktop. The muṣḥaf,
Tilāwah, the ayah sheets, a dua's page, qibla, hifz, month and fasting show
neither and were left. New captures: `hadith` (a hadith's page, "Islam is
built on five") and `library` (the shelf with a book begun), and a `hadith`
panel in `_phone.mjs` — sixth on Play, where `hifz` made room (Play takes
eight), sixth of ten on the App Store.

How each was taken:

- **Android** on `Mihrab_Shots_37`, the release APK installed over the old
  one. Plain storage is MMKV since 2.40.0, so state is set through the app,
  not by patching a database. Boot with the Mac's current resolver
  (`-dns-server $(scutil --dns | grep -m1 nameserver | awk '{print $3}')`:
  the address changes). Zone `Africa/Abidjan` by `cmd alarm set-timezone`,
  the clock by `date MMDDhhmm2026.00`, a test location provider set again
  after every clock change (a fix older than the clock reads "Not
  updated"), then a pull to refresh. The Sky theme takes the new hour only
  after Today has been shown, so visit Today before any other tab.
  `heads_up_notifications_enabled 0` keeps a prayer alert off the capture;
  clear the shade before entering demo mode. The Layout and Sky band cards
  in Settings answer a 120 ms press (`input swipe x y x y 120`), not
  `input tap`. Tablet: `wm size 2560x1600`, `wm density 320`; fold:
  `2208x1840`, `420`. Monday 30 November for the tablet and the fold: the
  dashboard shows the hadith of the day, and the 28th's is about the
  lavatory.
- **iPhone** on the iPhone 17 Pro simulator with a signed Release build,
  the clock by `simtime.dylib` (kept in `~/simtime`), taps by `idb` with
  the accessibility labels (`idb ui describe-all`). The Quran tab was
  taken on 6 November, when the memorised portions were due and not three
  weeks overdue.
- **iPhone Duo** (the App Store's `APP_IPHONE_DUO` slot, English only) on
  the "Mihrab iPhone Duo iOS27.1" simulator: raw captures in
  `branding/store/duo/` by `idb screenshot` (the cover display), copied to
  `store-raw/ios-duo` and built by `build.mjs appstore-duo` (six panels in
  the panels' design; `build_duo.py` and `store-duo/` are the old green
  ones and are no longer what the store shows). The app was installed fresh so that
  onboarding could ask for notifications (a simulator that was never asked
  has no Notifications page for the app, and every bell shows crossed out),
  and the muṣḥaf folder (`Documents/quran`) was copied from the iPhone
  simulator's container rather than downloaded again. idb's frames on the
  cover display can be one button off: open the month by
  `xcrun simctl openurl <udid> mihrab://month` and the muṣḥaf by
  `mihrab://read/67?initialPage=562`. The month is shot in the afternoon:
  after Maghrib the Sky theme draws it dark.
- **Desktop** by `desktop/scripts/steps-store-home.js` through `drive.js`:
  Playwright's clock holds the hour, `TZ=Africa/Abidjan`, 1440×900 at 2×.
- **iPad** on the iPad Pro 13″ simulator, the same build and helpers. The
  simulator is turned without its window (so with the Mac locked) by
  `python3 branding/tools/sim_orient.py <companion port> 2`: idb_companion
  1.7 has `set_orientation`, the Python client here does not, so the
  request is sent raw. With the clock moved by `simtime` a location fix
  reads as old and Today says "You seem to have travelled": launch once at
  the real time first, let "My location" find Casablanca, then launch at
  the scene's time. The status bar's date is the Mac's, so the scene is
  the day it was shot.

## Before you shoot

In the simulator, go to the OS-level **Settings** app first and set:

- **Display & Brightness → Light** (most of the shots) — Apple's listing reviewers prefer light mode for hero screenshots; it reads cleaner against their store template.
- **General → Language & Region → English** for the first language pass; we'll do an Arabic pass after.
- **Status bar**: open the simulator menu **Features → Toggle In-Call Status Bar** isn't needed, but **Device → Erase All Content and Settings** before the first shot gives you a clean status bar with full battery and full signal.
- The status-bar override (clean 9:41 / full battery / no notch icons) comes from `xcrun simctl status_bar … override --time '9:41' --batteryLevel 100 --batteryState charged --cellularBars 4 --wifiBars 3` — run that once before the screenshot session.

In Mihrab itself, complete the onboarding (location: pick "Sweden — Stockholm" or your real city) so every shot has real prayer times to display.

## The six shots

### 1 — Home, next prayer hero (light, English)

Mihrab's strongest screen: 64pt tabular time, three-letter prayer name above it, a calm rounded card. The launcher icon's deep teal is reflected in the accent.

- Open the app fresh.
- Make sure the home tab title says **Mihrab**, the location pin and Settings gear are in the header.
- Frame: title bar visible, NextPrayerCard centred, the day's prayer carousel just peeking under it.
- Cmd+S in the simulator.

### 2 — Quran reader (dark, English with translation)

Mushaf-style Arabic Uthmani text alongside the chosen translation reads beautifully in dark mode and shows off the typography work.

- iOS Settings → Light to **Dark**.
- In Mihrab → Quran tab → Surah Al-Mulk (#67). It's mid-length, recognisable, and the screen will show ~3 ayahs of Arabic + English.
- Make sure the translation toggle shows **Sahih International** (or Tafsir al-Muyassar if you want to highlight the Arabic exegesis).
- Frame: surah header (الملك / Al-Mulk / 30 ayahs · Meccan) at top, two ayah cards visible.
- Cmd+S.

### 3 — Dua library — Ayat al-Kursi (light, English)

The category chips along the top with the Arabic, transliteration, translation and source attribution show off the i18n + Arabic typography.

- Switch back to Light mode.
- Mihrab → Duas → **Morning** category → scroll to **Ayat al-Kursi** at the top.
- Frame: the category chip row + the full Ayat al-Kursi card (Arabic, transliteration, translation, source line).
- Cmd+S.

### 4 — Tasbih counter (dark, Arabic)

The tasbih screen is visually quiet — the big tabular 33-count number in the centre, the Arabic dhikr above it. Switching the simulator's language to Arabic for this single shot shows off the RTL polish.

- iOS Settings → General → Language → Arabic (or Mihrab → Settings → Language → Arabic if you don't want to flip the OS).
- Switch to dark mode if not already.
- Mihrab → Tasbih → **Subhanallah**. Tap the counter ~5 times so the screenshot shows "5 / 33" rather than "0 / 33" — proves it's interactive.
- Frame: Arabic dhikr at top, big "5 / 33" centred, Prev/Reset/Next row at bottom in Arabic.
- Cmd+S.

### 5 — Fasting tracker — upcoming Sunnahs (light, Arabic)

Demonstrates the Hijri awareness and the fasting/journal feature set. Looks particularly compelling in Arabic.

- Keep Arabic locale, switch back to Light mode.
- Mihrab → Fasting tab.
- Frame: TODAY hero card at top (showing "لم يُسجَّل صيام اليوم." / "سجّل صيام اليوم"), the three stat tiles, the upcoming-Sunnahs list (يوم عرفة, الأيام البيض, يوم عاشوراء visible).
- Cmd+S.

### 6 — Qibla compass (dark, English)

A wide hero shot with the dial, accent-tinted needle, and the bearing in degrees. Final shot in the carousel; closes strong.

- iOS Settings → Language → English, dark mode.
- Mihrab → Compass tile in QuickActionsGrid.
- Hold the device steady so the needle points at the Ka'bah; if the simulator can't simulate the magnetometer, drag the simulator itself to a stable position and the visual reads cleanly anyway.
- Frame: the full compass dial centred, the bearing readout below.
- Cmd+S.

## Optional 7th — widget preview

If you have time, the home-screen widget on iOS is a strong differentiator. Pin the medium widget to the simulator's home screen (long-press → + → Mihrab → medium → Done), then Cmd+S the home screen with the widget visible. Recommend this only if you have one screenshot slot left over — Apple shows the first 3 in the search results and the rest in the listing.

## Theme rotation summary

| # | Screen | Mode | Locale |
|---|---|---|---|
| 1 | Home — next prayer | Light | English |
| 2 | Quran reader | Dark | English |
| 3 | Dua — Ayat al-Kursi | Light | English |
| 4 | Tasbih counter | Dark | Arabic |
| 5 | Fasting — upcoming | Light | Arabic |
| 6 | Qibla compass | Dark | English |

Three light / three dark; four English / two Arabic. Shows the i18n surface without making half the carousel inaccessible to non-Arabic readers.

## After Cmd+S

Each screenshot lands on your **Desktop** as `Simulator Screenshot - iPhone 17 Pro Max - …png` at 1320×2868. Drag them straight into App Store Connect → My Apps → Mihrab → 1.0 (or the in-prep version) → Screenshots → 6.9-inch iPhone.

An app that ships an iPad build needs its own iPad pass: App Store Connect will not accept iPhone screenshots for the iPad slots. See "The store sets" below for the sizes and the folders they live in.

Localised App Store listings (Arabic, Swedish, French, etc.) can reuse the same screenshots — App Store Connect doesn't require localised images for each language.

## Where the simulator saves screenshots

By default `~/Desktop/Simulator Screenshot - <device> - <date>.png`. If your desktop is busy, change it via simulator menu **File → Save Screen As…** and pick a folder.

---

## The full retake with Minimal and the theme fans (2026-10-28)

Every store set, the site gallery, the README grid, the hero and the
feature graphic were taken again from this build, Casablanca on automatic,
Wednesday 28 October (the tablet panels Thursday 29th):

- **Store order.** Apple (iPhone 6.9″, nine panels): home, **minimal**,
  mushaf, tilawah, ayah, duas, tasbih, journal, month. Play phone (eight,
  Play's cap): home, **minimal**, mushaf, tilawah, ayah, duas, journal,
  qibla — tasbih made room. The iPad (eight) and the Android tablet (six)
  have no Minimal panel: on a wide screen Minimal keeps the full page, so
  the panel would repeat the first. The caption is `"minimal"` in
  `CAPTIONS`.
- **Two new fans** (`fan.py`, raw captures in `branding/fans/`), all at
  17:35, eleven minutes before Maghrib: `shot-themes.png` /
  `readme/12_themes.png` — Light, Dark, Sky Realistic (front), Sky
  Vibrant, Dark with the green colour theme; `shot-minimal.png` /
  `readme/13_minimal.png` — Minimal in Light, Dark, Sky Realistic (front),
  Sky Vibrant, and Sky at night (21:41, the one deliberate exception).
  Strings are `shots.fans.themes` / `shots.fans.minimal` in all 13
  languages.
- **Android** on `Mihrab_Shots_37`, its state set by patching `RKStorage`
  (the scripts were throwaway: force-stop, copy the db out as root, merge
  JSON into `catalystLocalStorage`, copy back, `chown`/`restorecon`). The
  clock is `date MMDDhhmm2026.00` with zone Africa/Abidjan, the demo status
  bar re-entered after every relaunch (and the notification shade cleared
  with "Clear all" — a stray notification icon otherwise sits by the
  clock). Automatic location only lands after a pull-to-refresh of Today
  with the test providers set. The practice graph: Log ⋯ → "Fill the past
  three months".
- **Apple** on the existing simulators with `simtime.dylib` built
  outside `~/Documents`. The iPhone was onboarded fresh (Allow
  notifications), then its app container was `rsync`ed to the iPad and the
  Duo — the Keychain (the prayer log) does not travel, so the log was
  filled again on each. The muṣḥaf, the tajweed colour pages and Al-Mulk
  in Abdul Basit were downloaded in the app on the iPhone first.

### The Android widgets figure (same day)

`and-widgets` (→ `shot-widgets-android`, `readme/09_widgets`) was retaken on
Thursday 29 October at 09:41, Fajr logged: Prayer times, Log today, Next
prayer, Hijri date and Continue reading on the Pixel launcher. Widgets are
added from the long-press menu → Widgets → search "Mihrab" → drag a preview
onto the page; each one opens its settings screen — scroll to the bottom
and Save, or the launcher drops the widget. The sheet animates slowly on
this AVD: wait about eight seconds after opening it before tapping.

`ios-widgets` is still the real-device capture: WidgetKit in the iOS 27
simulator only ever shows the placeholder (re-signing the extension with
its App Group entitlement did not change that).

## The home retake after the countdown change (2026-10-25)

The countdown's seconds now sit on the hours' and minutes' line, and the
next prayer's time stands at the far end of it, over that prayer's name.
Every capture showing Today was taken again, each at the same date,
second, theme and logged prayers as the one it replaces, so the panels
change in that and nothing else:

- Android, on a new `Mihrab_Shots_37` (API 37 google_apis, pixel_7,
  rooted) with the release build: `store/play/01_home`, the four other
  fan hours, `store/feature/home-sky-night` (also `and-home-night`),
  `and-home`, `and-home-dark`, `and-home-maliki`, and
  `store/play-tablet/01_home` (`wm size 2560x1600`, `wm density 320`).
  The zone was **Africa/Abidjan** — a fixed UTC+0 that reads Casablanca's
  times on old zone data — and the times were checked against the old
  panels before shooting. The khatmah was written into `RKStorage` for
  each date (started the day before, page 25 read to, so the card says
  "day 2 of 30 · 15 pages left today · page 26").
- iPhone 6.9″, iPad 13″ and the iPhone Duo, on the simulators that took
  the originals (their Keychains still hold the logged prayers). The
  simulator clock is the Mac's, so the app was run at the scene's time
  with a small interposer that shifts `CLOCK_REALTIME` for the one app:
  `SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=<simtime.dylib>`
  `SIMCTL_CHILD_MIHRAB_TIME_OFFSET=<seconds>`. Keep the dylib OUTSIDE
  ~/Documents — a sandboxed folder makes dyld wait on a privacy prompt
  nobody sees, and the app stays black.
- The simulator build must be signed (`CODE_SIGN_IDENTITY=-
  CODE_SIGNING_ALLOWED=YES`): an unsigned one has no Keychain, the
  journal never loads, and every circle reads "has not come yet".
- The iPad status bar's date ("Tue Oct 13") cannot be set (`--time`
  with a date shows the weekday of the wrong year), so the original
  capture's status bar was laid over the new one.
- The Duo is captured with `idb screenshot` (the cover display);
  `simctl io screenshot` returns the black inner display.

Each frame was picked from a burst around the target second so the
countdown's seconds match the original panel's.

## Wrong times corrected in place (2026-10-18) — READ BEFORE A RETAKE

Morocco moved to permanent GMT (UTC+0) on 20 September 2026 (tzdata 2026c).
The `Mihrab_API_37` emulator image carries older zone data, so every
Casablanca capture taken on it after that date shows the status-bar clock and
every prayer time **one hour late** (Maghrib 18:59 on 17 October, not 17:59).
The iPhone/iPad sets, shot with current zone data, were right — except their
month panels, and the Android tablet's, which were captured with an older
correction list and drift from Habous's table after ~13 October (sunrise 3–4
min, some prayers a minute).

These were corrected in place, digit by digit, from each capture's own
glyphs (the app's font where a digit was missing), keeping the scenario:
the Today shots, the month view and the shareable sheet, the Log, the Play
home panels (phone and tablet), the feature-graphic source, both fans, the
three store month panels, and `ios-widgets` (Stockholm on 3 September,
which still showed the old Sweden calculation: Fajr 03:03 for the certified
03:33). Every figure now matches mihrab-methods' certified times; the night
marks are what the current app computes (`injectNightTimes`). The bottom row
of the tablet month panel, half under the screen edge, was left as it was.

**Before the next Android retake:** give the emulator current zone data, or
set its zone to a fixed UTC+0 one, and check one time against
`mihrab-methods` (`timesFor`) before shooting the rest.

## The Realistic-sky retake (2026-10-16)

Realistic became the Sky theme's default colouring, and the hero took the
Sky design in every look, so everything showing the Today hero was shot
again on `Mihrab_API_37` with the current beta build, Casablanca on
automatic, Friday 16 October:

- `and-home`, `and-home-dark`, `and-home-maliki` — System look (light /
  dark), 09:41, Fajr logged. They now show the new hero in a plain look.
- `and-home-night` and `store/feature/home-sky-night.png` — Sky, 21:41,
  all five logged; the Play feature graphic is built from it.
- `store/play/01_home.png` — Sky (Realistic), 09:41;
  `store/play-tablet/01_home.png` — the same on the resized emulator,
  Thursday 15 October (the 16th's later logs would read "5 of 5").
- The two fans, rebuilt with `fan.py`: Sky (Realistic) at 07:05, 09:41,
  13:00, 17:45 and 19:25; the alerts for the day's five prayers.
- `github-hero.png` / `og-hero.png` — now built from the Android set
  (`store/play/01_home.png`, `and-mushaf`, `and-duas`) so the front phone
  shows the current hero.

### The site gallery through one day under Sky (same day, later)

The site's phone gallery (and so the README grid) was then retaken under
the **Sky theme, Realistic**, each screen at a different hour so the page
shows the theme's shades: Today at 18:35 (sunset, the low sun), Today
with the Mālikī times at 07:40 (sunrise cream), Today at 21:45 (night,
the moon) in the `home-dark` slot — captioned "at night" now —
Tilāwah playing at 19:25 and suggesting at 20:40,
the reciters at 09:15, the muṣḥaf playing at 16:45, the Tajweed sheet at
17:30 (golden), the night page at 23:00, memorising at 18:15, the Quran
tab at 06:55 (dawn), Qibla at 12:30, the month at 07:50, the shareable
sheet at 05:00, duas at 08:30, tasbih at 19:25, the log at 17:30 and
fasting at 10:00 — Casablanca, 17–18 October. The widget figures are
unchanged. The practice graph was filled with the Log's "Fill the past
three months", and the tajweed colour pages downloaded on the emulator.
`github-hero.png` / `og-hero.png` were then rebuilt from this set —
`and-home` (sunset), `and-mushaf` and `and-duas` — with `compose_wide.hero`.

Two emulator traps from this pass:

- **DNS.** This Mac resolves through a local resolver (`scutil --dns`
  shows a 127.x address) and plain UDP DNS out is blocked, so a cold-booted
  emulator has no names at all (`ping github.com` → unknown host) and every
  download sits at 0 %. Boot it with that resolver:
  `emulator -avd Mihrab_API_37 -no-window -dns-server 127.179.240.220`.
- **Location after a reboot.** `adb emu geo fix` stops landing once the
  clock is set ahead of the host's (the fix carries the host's time and is
  dropped as old), and the emulator's default spot is Mendocino County.
  Use a test provider instead, which follows the device clock:
  `cmd location providers add-test-provider gps`, `set-test-provider-enabled
  gps true`, `set-test-provider-location gps --location 33.5945,-7.62`
  (and the same for `fused`), then pull Today to refresh.

`uiautomator dump` never returns on these screens (the countdown keeps the
UI from going idle), so taps are aimed from screenshots: a 405-wide preview
is the 1080 screen divided by 2.667.

Not retaken: the iPhone and iPad store sets (`store/ios-6.9`,
`store/ipad-13`) still show the Vibrant hero of 2.31 — they need a
simulator build of this version. Run the emulator headless
(`emulator -avd Mihrab_API_37 -no-window`) when the Mac is busy: with a
window it was starved to the point that `adb shell` calls hung for minutes.

## The 2.28 set (2026-10-02) — READ THIS ONE FIRST

The store story now follows `branding/IDENTITY.md`: the companion, not a
prayer-times app. Every panel carries the descriptor under the wordmark
("Mihrab · The Muslim Companion"), and the first headline is the
identity's own headline. Eight panels per phone set, in pillar order:

| # | Android phone | iPhone 6.9″ / iPad 13″ | Pillar |
|---|---|---|---|
| 1 | Today | Today | Pray — "For every prayer, and everything between" |
| 2 | Mushaf, tajweed colour, recited word lit | same | Read and listen |
| 3 | Tilawah, playing | same | Read and listen |
| 4 | Āyah sheet, Tajweed tab | same | Read and listen |
| 5 | Duas — Āyat al-Kursī opened | same | Remember |
| 6 | Tasbih, part-way | same | Remember |
| 7 | Log | same | Yours |
| 8 | Qibla | Month (no magnetometer in a simulator) | Pray |

The Android tablet has six: Today, the spread, Tilawah, duas, log, month.

### The 2.31 home panel (2026-10-13)

The first panel of every set — Android phone, Android tablet, iPhone and
iPad — is the Today screen under the **Sky theme**, the look a new
install starts in since 2.31. It is the only Sky panel: the home panel
already shows it, so a second one would say the same thing twice. The
caption stays the identity's ("For every prayer, and everything
between"). The Play feature graphic is drawn from the night Today
screen rather than `01_home` (a pale day sky washes out at banner size),
and that is under Sky too: `branding/store/feature/home-sky-night.png`,
21:41 on Friday 2 October with every prayer logged — the five logged by
tapping each row's circle, after "‹" back from the tomorrow the screen
turns to after Isha. The full-screen alert is not in the store story.

How it was shot. Android: the 2.28 home recipe with `"appearance":"sky"`
in `prayerapp.settings.v1`; the emulator's `geo fix` only lands while
some app is actually asking for a location, so send it right after
launching Mihrab, not before. Apple: the app's data container was copied
from an already-onboarded simulator (`simctl get_app_container … data`)
so neither device ran the walkthrough; the notification permission is the
one thing that copy does not carry — toggle Prayer alerts off and on in
Settings → Notifications and allow the prompt, or Today opens with a
"permission denied" banner. The simulator clock is the host's, so the
Apple panels are the afternoon after Asr (Fajr, Dhuhr and Asr logged);
the Android ones are 09:41.

The sun on the phone's hero glows (the halo had been drawn only during
the launch run until `glowCy` in HeroSky.tsx fixed it): a home panel
with a bare sun is that old bug, not the look.

Captions live in `CAPTIONS` in `build_store.py`; one headline size per set
(`headline_size`), balanced wrapping (no orphan word), and a landscape-only
line break where the tablet's text column needs one (`LANDSCAPE_HEADLINES`).
F-Droid file names are now SLOTS (`FDROID_SLOTS`): the panel in position n
overwrites whatever file F-Droid already holds at n, so reordering the story
never leaves a stale screenshot on the listing.

How this set was shot, for next time: Android on `Mihrab_API_37` with the
beta build (`assembleGithubBeta`, installs beside nothing), clock pinned
with `adb shell date 100209412026.00` and the zone set to
`Africa/Casablanca`; the tablet by `wm size 2560x1600` + `wm density 280`
on the same emulator. iOS on a fresh install per simulator, onboarding
run through, the muṣḥaf fonts copied across from a simulator that had
them (`Documents/quran`), the app launched with
`SIMCTL_CHILD_TZ=Africa/Casablanca` so its times are Casablanca's, and the
status bar pinned to the same zone's clock. One emulator or simulator at a
time, shut down before the next one boots.

Not yet handled: an iPad in iPadOS 26 draws a resize grabber in the
bottom-right corner, and the simulator offers no way to turn windowing off.

### The two fans (2026-10-13) — the Sky theme and the full-screen alerts

Two pictures on the site and in the README are not single captures but
five phone captures fanned into one — a hand of cards, the middle one in
front, every screen's top in view, on a transparent ground:

- `shot-sky.png` / `11_sky.png` (Today under the Sky theme at five hours)
  was removed on 2026-10-28 as out of date; the themes and Minimal fans
  (`shot-themes.png`, `shot-minimal.png`) show the Sky theme now.
- `docs/assets/img/shot-alerts.png` / `branding/readme/10_alerts.png` —
  the Android full-screen alert for the five prayers under the Sky theme:
  Fajr, Dhuhr, Asr (front), Maghrib, Isha.

They are built by `branding/tools/fan.py OUT.png A B C D E` from 1080×2400
captures; the result is 1600×926. The site lists them in `FANS` in
`scripts/build-site.js`, each with its own cache-buster — bump it when a
fan is retaken — and captioned from `shots.fans` in
`scripts/site/strings.json` in all thirteen languages;
`__tests__/shotParity.test.ts` holds the README and site copies to the same
bytes. The hours were captured on `Mihrab_API_37` with the Sky theme on,
the clock pinned per capture; the alerts by firing each prayer's alarm
(`PrayerAlarmActivity`) with the theme on. The single home shots
(`shot-home*`, `01_home.png`) stay on the default theme on purpose — the
fan is where Sky is shown, so the gallery keeps showing what a fresh
install looks like.

---

## The 2.18 set (2026-09-09) — superseded by 2.28

The current set. `branding/screenshots-2.18/` holds the raw captures every
piece of imagery is built from, and three commands turn them into
everything:

```sh
python3 branding/tools/build_store.py    # the four store sets + Play's two assets
python3 branding/tools/build_shots.py    # the site gallery, the README grid, the cache stamp
node scripts/build-site.js               # rewrite the thirteen language pages
python3 branding/tools/verify_store.py   # must print ALL STORE ASSETS PASS
```

Then the hero and the Play feature graphic, which come from `compose_wide`:

```sh
python3 -c "import sys; sys.path.insert(0,'branding/tools'); from compose_wide import hero, feature_graphic; S='branding/screenshots-2.18/'; hero('branding/github-hero.png', S+'ios-home.png', S+'ios-mushaf.png', S+'ios-duas.png'); feature_graphic('branding/play-feature-graphic.png', S+'ios-home.png')"
cp branding/github-hero.png docs/assets/img/og-hero.png
```

### What the app has to be set up as

Casablanca on automatic (so the chip reads a city and not a pair of
coordinates — the manual search stores the result's full label, which
truncates to "Casablanca, Pachalik…", while automatic reverse-geocodes to
"Casablanca Auto"), the 24-hour clock, notifications granted so the rows
carry bells rather than crossed-out ones, three prayers logged, the
practice graph filled from the Log's own "Fill the past three months",
a fast marked, the tasbih part-way through a set, and the muṣḥaf
downloaded. The Mālikī rows are OFF for the home shots and ON for the
one figure that is about them (`and-home-maliki`).

### What each capture is for

Everything comes from ONE Android phone set plus one capture each from the
tablet, the iPhone and the iPad. The site's phone figures, the README grid
and the Play/F-Droid phone set are all the same seventeen Android files —
which is the point: the page used to carry a handful of images no script
knew about (fasting, memorising, the reciters, Tilāwah, the Android
widgets) and they went a release and a half stale beside the ones next to
them. `shotParity.test.ts` now holds the README and the site
byte-identical, and `build_shots.py`'s two lists are the whole of it.

### Capturing on Android, headless

The phone emulator (`Mihrab_API_37`) is rootable, which is what makes the
clock settable — and the clock is what the sky is drawn from, so it is not
a detail. The tablet AVD is a Play image and is NOT rootable, so its clock
cannot be set at all: capture the tablet set by resizing the PHONE
emulator instead, which also spares you a second setup and a second
180 MB muṣḥaf download.

```sh
export ANDROID_SERIAL=emulator-5554
adb root; adb shell settings put global auto_time 0
adb shell date 0909094126                      # 09:41, to match the demo clock
adb shell wm size 1080x2400; adb shell wm density 420    # the phone set
adb shell wm size 2560x1600; adb shell wm density 320    # the tablet set
adb shell settings put system time_12_24 24
adb shell cmd appops set com.prayer_times SCHEDULE_EXACT_ALARM allow
adb emu geo fix -7.6200 33.5945                # longitude first
adb shell cmd uimode night yes|no              # the dark figures
```

Demo mode drifts if you broadcast it twice — a second `network … wifi
show` adds a second wifi glyph to the status bar. Send `exit` first, then
`enter` and the five commands once each, before every capture.

### Capturing on iOS, headless

`idb ui tap` does nothing at all until a companion is connected for that
UDID, and it fails silently rather than erroring:

```sh
idb_companion --udid <iphone-udid> &                  # default port 10882
idb_companion --udid <ipad-udid> --grpc-port 10884 &
idb connect localhost 10882; idb connect localhost 10884
idb ui describe-all --udid <udid>   # frames are POINTS, and are CONTENT
                                    # coordinates in a scroll view — a row
                                    # at y=1039 on a 1376pt screen is off
                                    # the bottom and cannot be tapped
xcrun simctl privacy <udid> grant location-always com.hassan.prayerapp
xcrun simctl location <udid> set 33.5945,-7.6200
xcrun simctl status_bar <udid> override --time '9:41' --batteryLevel 100 \
  --batteryState charged --cellularBars 4 --wifiBars 3
```

Three things a simulator cannot do, and what was done instead:

- **The clock is the host's.** There is no way to set a simulator's time,
  so the iOS and iPad sets were shot in the evening and show the night
  sky with the moon. That is honest and rather good, but it does mean the
  Apple sets and the Android sets are different times of day.
- **No magnetometer**, so the Qibla dial reads "Live compass unavailable".
  The iPhone set therefore has SIX panels and no qibla; the Android sets
  keep theirs, because the emulator's sensors answer.
- **WidgetKit timelines do not populate.** A widget added to a simulator
  home screen stays on "Open Mihrab" however often the app is opened, so
  `ios-widgets.png` is still the real-device capture from the 2.14 pass —
  the one image in the set that is not from this build. The Android
  widgets figure IS current, and it is the one that matters: the Sky
  widget is Android-only.

Adding a widget on the simulator, for when that changes: long-press the
home screen (`idb ui tap --duration 2.0`), **Edit → Add Widget**, tap the
search field before typing, then the app, then "Add Widget".

### The Mac spread, and why the wide figure comes from a tablet

`branding/tools/build_shots.py` used to crop the app window out of a
full-desktop capture. That needs the Mac's screen awake AND unlocked at
the moment of the capture, and a machine that locks itself on a timer will
hand you a black frame or a lock screen instead — which is exactly what
happened here. A landscape tablet shows the same facing-page spread at
16:10, so `wide()` scales that instead and `mac_window()` waits for the
day a Mac capture is to hand. If you take one, check
`ioreg -n Root -d1 -r | grep IOConsoleLocked` first.

---

## The 2.14 set (2026-09-03) — superseded, kept for the reasoning

> The folder this section names is gone: the 2.18 set replaced it, and
> `build_shots.py` reads `branding/screenshots-2.18/` now. The commands
> below are here for the argument they make about caching, not to run.

`branding/screenshots-2.14/` held the raw captures the README and website
imagery were built from, and `branding/tools/build_shots.py` is what
builds it:

```sh
python3 branding/tools/build_shots.py
```

Phone captures go in at their own resolution (Android 1080×2400, iPhone
1206×2622); the script scales each to 1800 tall and centre-crops to 810
wide, which is the 9:20 box the site's gallery declares. The Mac capture is
a whole desktop — the script finds the app window by scanning for the light
rectangle inside the wallpaper, so a differently-placed window still crops
correctly.

Only the files the script names are kept here. To refresh the set, replace
a capture under the same name and run the script again; the hero and the
Play feature graphic come from `compose_wide.py` and are regenerated with:

```sh
python3 -c "import sys; sys.path.insert(0,'branding/tools'); from compose_wide import hero, feature_graphic; S='branding/screenshots-2.14/'; hero('branding/github-hero.png', S+'ios-home.png', S+'ios-mushaf.png', S+'ios-duas.png'); feature_graphic('branding/play-feature-graphic.png', S+'ios-home.png')"
cp branding/github-hero.png docs/assets/img/og-hero.png
```

The script also carries a cache stamp — it writes `?v=<today>` into the
site generator's own `SHOT_V` (it used to rewrite `docs/index.html`
directly, which the generator then disowned on its next run). The filenames stay the same from one set to the next, so
without it a returning visitor is served the OLD images out of their browser
cache with nothing to tell them — which is exactly what happened when the
2.14 set went live: correct bytes on the server, August's screenshots on the
screen. The stamp is written by the same command that writes the images, so
the two cannot drift apart.

---

## The store sets (2026-09-03)

Two sizes, and only two, because they are the two Apple actually requires.
App Store Connect scales them down for every smaller class on its own, so a
6.5″ or 6.3″ set buys nothing and is one more thing to let go stale.

| Slot | Pixels | Raw shots | Captioned panels | Upload from |
|---|---|---|---|---|
| iPhone 6.9″ | 1320 × 2868 | `branding/store/ios-6.9` | `branding/store-previews` | `fastlane/screenshots/ios/6.9` |
| iPad 13″ | 2064 × 2752 | `branding/store/ipad-13` | `branding/store-previews-ipad` | `fastlane/screenshots/ipad/13` |

Raw shots are the untouched simulator captures. The captioned panels are what
goes on the product page. Both are built by one script:

```sh
python3 branding/tools/build_store.py
```

It refuses to run on a shot that is the wrong size or that still carries an
alpha channel — `simctl io … screenshot` writes RGBA, and App Store Connect
rejects any PNG with alpha, so flatten before committing:

```python
from PIL import Image
im = Image.open(path)
bg = Image.new("RGB", im.size, (255, 255, 255))
bg.paste(im, mask=im.split()[-1])
bg.save(path)
```

The caption for each panel lives in `CAPTIONS` in `build_store.py`, keyed by
the raw file's name — so the numbering in the file name is also the order the
panels appear in on the product page.

### The seven panels

| # | Screen | Why it's in |
|---|---|---|
| 1 | Home — next prayer | The hero. Countdown, today's times, the ayah of the day. |
| 2 | Mushaf — Al-Baqarah, playing | The reader *with the mini player up and a word lit*, which is the one thing a static list of features can't convey. |
| 3 | Month | The whole table filled in — proof of the offline year. |
| 4 | Duas | Ayat al-Kursi with Arabic, transliteration, translation, source. |
| 5 | Tasbih | Counter part-way through a set, so it reads as used rather than empty. |
| 6 | Log | The practice grid and today's row — the journal nobody expects. |
| 7 | Qibla | iPhone only. |

Qibla is left out of the iPad set: a simulator has no magnetometer, so the
dial sits on "Starting compass…", and on a 13″ canvas that is mostly empty
page. On the iPhone it still reads, because the bearing is the whole top of
the screen.

### Capturing

Both simulators take synthetic taps, so the whole pass runs headless:

```sh
IPHONE=$(xcrun simctl list devices | grep 'iPhone 17 Pro Max' | grep -o '[0-9A-F-]\{36\}')
xcrun simctl status_bar $IPHONE override --time '9:41' \
  --batteryLevel 100 --batteryState charged --cellularBars 4 --wifiBars 3
idb ui tap --udid $IPHONE <x> <y>        # device POINTS, i.e. pixels ÷ 3
xcrun simctl io $IPHONE screenshot shot.png
```

`idb ui describe-all --udid <udid> --json` gives every element's label and
frame, which is how the taps are aimed — never guess from a screenshot's
pixels. Filter it hard; on the Log screen it prints a row per day of the year.

Two things that cost time last pass:

- A fresh simulator has no muṣḥaf pages, so the reader renders blank. Copy the
  `Documents/quran` folder across from a simulator that has already downloaded
  it (`xcrun simctl get_app_container <udid> com.hassan.prayerapp data`) —
  185 MB, and much faster than downloading again inside each device.
- Neither `simctl` nor `idb` can rotate a device. The iPad set is therefore
  portrait, where the spread reader shows one page plus the surah sidebar.
  Landscape needs the Simulator GUI and `cmd+left` / `cmd+right`.

---

## Google Play and F-Droid (2026-09-03)

The two Android stores want opposite things from the same screenshots, so
they get different files out of the same captures.

| Slot | Pixels | Raw shots | Goes to |
|---|---|---|---|
| Play phone | 1080 × 2160 panel | `branding/store/play` (1080 × 2400) | `branding/play-previews` |
| Play tablet | 2560 × 1440 panel | `branding/store/play-tablet` (2560 × 1600) | `branding/play-previews-tablet` |
| Play feature graphic | 1024 × 500 | built from `01_home` | `branding/store/play` |
| Play icon | 512 × 512, 32-bit | — | `branding/store/play` |
| F-Droid phone | 1080 × 2400 | the same raw shots | `fastlane/metadata/android/en-US/images/phoneScreenshots` |
| F-Droid tablet | 2560 × 1600 | the same raw shots | `.../images/tenInchScreenshots` |

**Play gets the captioned panels, F-Droid gets the raw screenshots.** That is
each store's own convention: Play's listing is a marketing carousel, while the
F-Droid client shows the images at device width beside a description it is
already displaying, where a phone-inside-a-phone wastes most of the frame.

`python3 branding/tools/build_store.py` builds all of it, Apple's sets
included, and

```sh
python3 branding/tools/verify_store.py
```

checks every file against the rule its store actually enforces — exact
pixel size, no stray alpha, Play's aspect caps, the minimum count per slot.
It must print `ALL STORE ASSETS PASS` before anything is uploaded. It
exists because a whole Play set shipped at a ratio Play rejects and nothing
in the repo said so.

### The sizes are a rule, not a preference

Play caps a screenshot's long side at **twice** its short side. A phone
capture is 1080 × 2400 — ratio 2.22 — so **the raw shot cannot be uploaded**,
and the whole previous set (1320 × 2868, ratio 2.17, and 1080 × 2410) was out
of spec. The panel is composed at 1080 × 2160, which is exactly 2.00.

Tablet screenshots are stricter still: **16:9 landscape or 9:16 portrait
only**, 1080–7680px, at least four per slot. The tablet emulator is 2560 ×
1600 (16:10), so those panels are composed onto a 2560 × 1440 canvas by
`compose_landscape()` — text left, device bleeding off the right. Play's
seven-inch and ten-inch slots take the same files; upload the set twice.

The feature graphic and the phone panels must have **no alpha**;
`screencap` writes RGBA, so `build_store.py` refuses any raw shot that still
carries a channel it should not. The icon is the one asset Play wants as
32-bit *with* alpha.

### Capturing

```sh
export ANDROID_SERIAL=emulator-5554          # or -5556 for the tablet
adb shell settings put global sysui_demo_allowed 1
adb shell cmd overlay enable com.android.internal.systemui.navbar.gestural
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
adb exec-out screencap -p > shot.png
```

Demo mode is Android's answer to `simctl status_bar override`: a fixed 9:41,
a full battery and no notification icons. Switching to gesture navigation
replaces the three-button bar with a single pill, which is what a current
phone looks like.

Notes from this pass:

- `adb shell input text` sends **one** field. Tapping the next field between
  two `input text` calls does not always move focus, and both strings land in
  the first one — check the field after typing rather than after saving.
- A tablet emulator can pop Android's own "Try out your stylus" dialog over
  the app the first time a text field is focused. Dismiss it before aiming
  any more taps; its buttons sit where the app's do.
- The tablet needs the ~180 MB mushaf downloaded before the reader shows
  anything, and the progress bar sits across the top of the screen while it
  runs. Wait for it to finish before capturing the spread.
- The floating tab bar is 88% opaque by design (`translucentSurface`), so
  whatever is behind it reads through faintly. Scroll so that something quiet
  is under the bar, not a card mid-sentence.

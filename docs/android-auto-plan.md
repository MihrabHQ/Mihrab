# Tilāwah in the car: Android Auto plan

Status (2026-12-11): waiting. Built; Android Auto itself has not run it (a Google sign-in and a head unit).

Status: phases 0 to 2 built, 2026-12-11, except what section 10 lists as not built.
Not yet run against Android Auto itself: that needs the Desktop Head Unit
and a phone with Android Auto on it.

## 1. What this is, and who it is for

Someone who listens to the Qur'an on the way to work, revises their hifz by
ear on the school run, or puts Al-Kahf on every Friday. Today they start it
on the phone before driving and cannot safely change anything afterwards.
With this, Mihrab appears in the car's media apps beside the music and
podcast apps: they pick a surah, a juz or today's revision from the car's
screen or by voice, and it carries on where they stopped.

That is the whole feature. It is a recitation player, which is exactly the
kind of app Android Auto is for. It is not the prayer app squeezed onto a
dashboard: no Qur'an text, no settings, no prayer table as a screen.

Android Auto draws everything. An app of this kind supplies a browse tree,
a media session and answers to voice requests; it cannot draw a pixel. So
"making the most of the platform" means using every part of that contract
well. Section 3 lists each part and what Mihrab does with it.

## 2. What the driver gets

**Four tabs** (the platform's limit):

| Tab | What is in it |
|---|---|
| **Listen** | Carry on (surah, ayah, reciter, with how far through it is). What suits now: the same suggestions the Listen page makes (Al-Kahf from Thursday's maghrib, Al-Mulk and As-Sajdah at night, the three Quls morning and evening). Shuffle surahs. Recently played. |
| **Qur'an** | Surahs (114, grouped by juz with group titles) and Juz (30). A surah plays from its start and goes on into the next, as a listen does in the app. A juz plays from its first ayah. |
| **Hifz** | Today's revision portions, each playable on repeat; "all of today's revision" as one item; the portion being memorised. Only shown to someone who uses Hifz; otherwise the tab is **Passages**: Āyat al-Kursī, the end of Al-Baqarah, the three Quls, Al-Fātiḥah. |
| **Reciters** | The reciters the person has chosen or downloaded first, then the rest. Choosing one sets the voice for the drive and returns to what was playing. Downloaded recitations carry the platform's downloaded mark. |

**The playing screen:** the surah's name and "Ayah 10 of 110", the reciter
beneath, one still image. Play and pause. Previous and next move by surah,
as the lock screen's arrows already do. Extra buttons, in this order:
repeat (off, this ayah, this surah, this portion), back one ayah, forward
one ayah, speed, shuffle. The queue lists the surahs coming up, not 286
ayahs.

**Voice:** "Play Surah Yasin", "Play Juz Amma", "Play Ayat al-Kursi",
"Play Al-Baqarah by Al-Husary", and plain "play" or "play Quran", which
carries on from the last place. "Pause", "next" and "previous" work as on
any player.

**Search** from the car's keyboard or the "search results" button: surahs,
juz, passages and reciters, grouped under those four headings.

**Next prayer:** one row at the top of Listen, "Asr 14:12 · in 1 h 23 min",
which opens to today's times. It is read when the screen opens and does not
tick. Behind a switch in Settings and behind one constant in code, because
it is the one thing here that is not media (section 8).

**What it never does:** start playing because the car connected; show
Qur'an text; ask the driver to pick up the phone, except in an error that
truly needs it, worded "when it is safe".

## 3. The platform, part by part

Each row is something Android Auto offers a media app. "Use" is what Mihrab
does with it; nothing the platform offers is left unused without a reason.

| Platform offers | Use |
|---|---|
| Up to four root tabs, browsable only, white monochrome icons, short labels | The four tabs above, with tintable vector icons |
| Browsable and playable items, an item can be both | A surah is playable; a juz and a revision day are both (tap plays all, or browse in) |
| List, grid, category list and category grid styles, per tree and per item | Lists throughout. Category list for the folders in Qur'an. No grids: there is no artwork to tell 114 tiles apart |
| Group titles | Surahs under their juz; search results under four headings; Listen under "Carry on", "For now", "Recent" |
| Completion status and percentage on a row, live while it plays | Surahs show how far the last listen got. Hifz portions show today's done / not done |
| Downloaded / downloading / not downloaded mark | Per surah for the chosen reciter, so a driver without signal sees what will play |
| Play from media id | Every playable row |
| Play from search (voice), including the empty query | Section 2's phrases. Empty query carries on, or plays the suggestion for now when nothing was ever played |
| Structured voice extras (title, artist, album, genre, playlist) | Title is the surah or passage, artist is the reciter, album is the juz. Falls back to the raw words |
| Browsable search (`onSearch`) | Same matcher as voice, results grouped |
| Standard transport actions, skip slots | Play, pause, stop, previous surah, next surah, seek |
| Custom playback actions with icons | Repeat, ayah back, ayah forward, speed, shuffle |
| Queue with a marker on the playing item | The surahs ahead, titled with the reciter |
| Subtitle and description links to another item | The reciter's name on the playing screen opens Reciters |
| Custom browse actions (per-row buttons) | "Download for this reciter" on a surah, where the host says it supports them (the docs describe them for cars with Google built in; Android Auto is checked in phase 2) |
| Error state with a localized message | No connection and not downloaded; reciter unavailable; storage full on download |
| No autoplay; resume on a bare play | The place, reciter and queue are already kept by the app (`listenProgress`); a bare play carries on from it |
| Root hints (tab limit, supported flags, browse-action limit) | Read and obeyed, not assumed |
| Caller check in `onGetRoot` | Only Android Auto, cars with Google built in, the Assistant and the system get the tree; every other caller gets an empty root |

Not used, and why: explicit-content mark (not applicable); video and
templated apps (a different app type, and templated apps do not run when
installed outside Google Play).

## 4. How it is built

### 4.1 The constraint

Tilāwah plays through `react-native-track-player` 4.1.2. Its Android
service is not a media browser, so the car cannot see it. Version 5 has
Android Auto built in but is commercially licensed, which F-Droid cannot
carry; version 4 is Apache-2.0 and frozen. So the browser is ours.

### 4.2 The pieces

```
Android Auto ──browse/search──▶ MihrabMediaBrowserService (Kotlin, new)
     │                                 │ reads
     │                                 ▼
     │                          Car catalogue (JSON in SharedPreferences,
     │                          written by JS whenever it is alive)
     │
     └──play / voice / buttons──▶ the player's own MediaSession
                                       │ forwards what it cannot answer
                                       ▼
                                 Headless JS task "CarPlayback"
                                 → playback.ts (listenFrom, playRange, …)
```

1. **`MihrabMediaBrowserService`**: a `MediaBrowserServiceCompat` from
   AndroidX media (Apache-2.0, no Google Play Services, already on the
   classpath through the player). Serves the tree and search from the
   catalogue. Declared with the `android.media.browse.MediaBrowserService`
   action and the `com.google.android.gms.car.application` meta-data
   pointing at `automotive_app_desc.xml` (`<uses name="media"/>`). The
   meta-data name is a string, not a dependency.

2. **The car catalogue**: the same pattern as the widgets and the Tilāwah
   home-screen card. JavaScript writes one JSON document whenever it is
   alive and something in it changed: surah names in the app's language,
   the reciters and which is chosen, what is downloaded, the listen's
   place, today's suggestions, today's Hifz portions, the next prayer. The
   service reads it with the app closed, so the tree answers at once. What
   never changes (juz boundaries, ayah counts) is a table in Kotlin, held
   to the TypeScript one by a test.

3. **One session, the player's.** The car must be given the same media
   session the notification and lock screen use, or the driver sees two
   players. That session is private inside the player's audio library
   (`BaseAudioPlayer.mediaSession`, with a `MediaSessionConnector`). The
   plan is to reach it in one place, through the existing
   `react-native-track-player+4.1.2.patch`: `MusicService` exposes the
   session token, and installs a playback preparer on the connector so
   that play-from-id, play-from-search and a bare play reach us.
   **This is the spike (phase 0).** If it cannot be made solid, the
   fallback is to vendor the audio library (kotlinaudio 2.1.0, Apache-2.0)
   as a module and make the two fields public there.

4. **Starting playback with the app closed**: the Tilāwah widget already
   does this (`TilawahWidgetHeadlessService` → the `TilawahWidget` task →
   `playback.ts`). A sibling task, `CarPlayback`, takes a media id or a
   search and calls the same functions the Listen page calls
   (`listenFrom`, `playRange`, `listenNextSurah`, `setPlaybackRate`). No
   second player and no second queue logic.

5. **Media ids** are plain and versioned: `s:18` (surah), `s:18:10` (from
   an ayah), `j:30`, `p:kursi`, `h:today`, `h:<portionId>`, `r:<reciterId>`,
   `resume`, `shuffle`. One parser in TypeScript, one in Kotlin, the same
   fixtures for both (the widget contract's way).

6. **The matcher** for voice and search lives in TypeScript beside
   `searchReciters` and `foldForSearch`, which already fold Arabic and
   Latin spellings. Surah names in Arabic, the app's 13 languages and the
   common transliterations ("Yaseen", "Ya-Sin", "يس"), ordinal forms
   ("surah 36"), "juz 30" / "Juz Amma", the named passages, reciters as
   the artist. Search results for the car's keyboard come from the same
   function through the catalogue's index, so they do not need JS alive.

### 4.3 The playing screen's bar

A whole-surah recitation is one file: the bar is the surah, and
`seekInRecitation` already maps a drag to an ayah. An ayah-by-ayah reciter
is 6-second files; the car would show a bar that resets every ayah. For
those the session reports the surah's position as ayah n of N (duration N,
position n) with seeking mapped to ayahs. Decided in phase 1 on the head
unit, since it depends on how the car draws it.

### 4.4 The rules it has to pass

Google's car quality list, the ones that bind this design:

- **MA-1** no autoplay: the session starts paused or stopped; only a
  driver's action plays.
- **DR-2 / DR-3** launch and content within 10 s, **DR-1** buttons answer
  within 2 s: the catalogue makes browsing instant; a cold play shows
  "connecting" at once while the headless task starts. Measured in phase 1
  on a mid-range phone, not the Pixel.
- **VC-1** voice commands: section 2.
- **IU-1 / SA-1 / ST-1** one still image, nothing animated, no scrolling
  text: the playing screen's title changes at an ayah boundary, which is
  allowed; nothing else moves.
- **VD-1..3** white tintable icons, colours the car can adjust.
- **EP-2** restore state on relaunch: `listenProgress`.
- **PC-1** nothing outside the app type: see the prayer row, section 8.

## 5. In the app

- **Settings › Devices › Android Auto**: what it does; for an install from
  F-Droid or GitHub, the three steps to turn on "Unknown sources" in
  Android Auto's developer settings; the switch for the next-prayer row;
  "on a bare play: carry on / what suits now".
- Nothing else changes. The Listen page, the widget, the notification and
  the car are four faces of one listen.
- Every new string in all 13 locales. Tab labels and error messages are
  written into the catalogue in the app's language, with fallbacks in
  `res/values` for a catalogue not yet written.

## 6. Distribution

| Channel | What happens |
|---|---|
| **Google Play** | The listing is reviewed against the car quality list before Mihrab shows in Android Auto for Play installs. Submit when phase 2 is done; expect a round or two. |
| **F-Droid** | Builds as it is: no new Google dependency. Shown in the car once the person turns on "Unknown sources" in Android Auto's developer settings (AntennaPod and others work this way). Said plainly in Settings and the README. |
| **GitHub / Obtainium** | As F-Droid. |
| **Cars with Google built in** (Android Automotive OS) | A separate build and a separate Play review. The service and catalogue are reusable as they are. Not in this plan's phases; noted as phase 5. |

## 7. Phases

Each phase ends in something usable and is checked on Google's Desktop
Head Unit with the Pixel before it is called done.

**Phase 0: the spike.** Hand the player's session to a bare browser
service with one hard-coded surah. Proves: Mihrab is listed in the car;
play, pause, next from the car's screen; one player, not two; the session
survives the app being swiped away and the car reconnecting. Decides
patch versus vendoring (4.2, point 3). If neither holds, stop and rethink
before anything else is built.

**Phase 1: a real player.** The catalogue; Listen and Qur'an tabs; play
from any row with the app closed; carry on; previous and next surah;
seek; the queue; voice for surahs, juz and the empty query; errors; the
caller check; the Settings card. This alone is worth shipping to F-Droid
and beta users.

**Phase 2: everything the platform allows.** Hifz / Passages tab and
repeat modes; Reciters tab with downloaded marks; custom actions (repeat,
ayah steps, speed, shuffle); completion marks; browsable search with
groups; voice for passages and reciters; the reciter link on the playing
screen; custom browse actions where the host supports them; the
next-prayer row.

**Phase 3: Play.** Run Google's Media Controller Test app's verification;
the quality list line by line; listing text and screenshots; submit; fix
what review returns.

**Phase 4: CarPlay** with the same catalogue and media ids, once Apple
grants the audio entitlement (request it at the start of phase 1; the
wait is on their side). The CarPlay countdown through the Live Activity
is separate and small, and can go first.

**Phase 5: cars with Google built in.**

## 8. Risks and open questions

1. **The session.** Reaching into the player library is the one fragile
   joint. Mitigation: one place, a test that fails loudly if the field or
   the connector moves, the vendoring fallback. Longer term the frozen v4
   player is a liability anyway; a player of our own on Media3 would make
   this joint disappear, and is its own project.
2. **Cold start.** A play with the app dead has to boot JavaScript. The
   widget does it today; the car's 10-second rule is the bar. If a
   mid-range phone misses it, the first track of a resume can be started
   natively from the catalogue while JS catches up.
3. **The next-prayer row and Play review.** It may be read as a feature
   outside the media app type (PC-1). It ships off by default for Play
   builds until a review has passed with it, and can be dropped without
   touching the rest.
4. **Voice routing is Google's.** "Play Surah Yasin on Mihrab" depends on
   the Assistant or Gemini passing the request to us, and on its handling
   of Arabic names. The matcher can be perfect and a phrase still not
   arrive. Tested per language in phase 2; documented honestly.
5. **Ayah-by-ayah reciters and the bar** (4.3).
6. **Custom browse actions on Android Auto** are not confirmed by the
   docs; the plan does not depend on them.
7. **Testing in a real car.** The head unit emulator covers most of it;
   Bluetooth-only cars, wireless Android Auto and a reconnect mid-surah
   need a car. One real drive before phase 3.

## 9. What done looks like

- With the app closed and the phone in a pocket: connect, open Mihrab in
  the car, tap "Carry on", and the recitation resumes at the ayah it
  stopped on, in under ten seconds, on a mid-range phone.
- "Play Surah Al-Kahf" by voice plays it with the chosen reciter.
- Every row of section 3 is either working or struck out with a reason.
- No second media notification, no autoplay, nothing on the phone to tap.
- F-Droid build green; the Play listing approved for Android Auto.
- Tests: the catalogue and media ids (TypeScript and Kotlin against one
  set of fixtures), the matcher (names in all 13 languages and the common
  transliterations), the session joint, and the quality-list items that
  can be checked in code (starts paused, caller check, no autoplay).

## 10. Progress

**Phase 0, the spike: done (2026-12-10), on the API 37 emulator.**

Checked with `CarProbeReceiver` (debug builds; it plays the car's part from
adb, see its header):

- With the app force-stopped, a connection completes with the player's own
  session, state "none", nothing playing: 3.6 to 7 s on a debug build
  loading its JavaScript from Metro. A release build is to be timed.
- The tree: Tilawah (Carry on), Quran (114 surahs, 30 juz), in the app's
  language.
- Play a row, pause, play, next surah, previous surah, a bare play, and
  spoken requests in English and Arabic ("surah yasin", "play juz 29",
  "الكهف") all land on the one listen the app and its notification show.

What the spike found, and what was done about each:

1. **The session is reachable by reflection** (`mediaSession`,
   `mediaSessionConnector` on KotlinAudio's `BaseAudioPlayer`), from the
   patch that already reaches its ExoPlayer. No vendoring needed.
   `__tests__/carSessionJoint.test.ts` pins the names.
2. **Android will not start a service because a car connected.** Both the
   headless task's service and the player's own are refused. So `prepare`
   runs its JavaScript task in the process as it is (`CarPlayback.runInPlace`),
   and the player's service is set up bound when its start is refused
   (`MusicModule.setupPlayer`).
3. **A bound-only player service never ran the JavaScript that listens for
   pause, next and previous.** Found as "pause does nothing". The service
   now starts that task itself when it is set up without having been
   started.
4. **`juzStarts(pages)` is a page's answer, up to a page late.** "Play juz
   4" began at 3:101; the juz begins at 3:93. The car uses the exact list
   (`JUZ_STARTS_HAFS`), held to the pages by a test.

Still open from phase 0, and only answerable with Android Auto itself:

- That a press in the car lets the player's service go to the foreground
  with the app closed. On the emulator, with nothing bound to the app, a
  listen started from the background is frozen by the system within a
  second; a car's binding and its session callback are what should allow
  it, and the head unit is where that is seen.
- The token when the player is destroyed and made again while the car stays
  connected: a browser service takes one token for its life.

**Phases 1 and 2: built (2026-12-10/11), checked the same way.**

| Plan | State |
|---|---|
| Tabs: Tilawah, Quran, Hifz (when revision is due), Reciter | Built. `carTree` writes the whole tree; Kotlin draws rows and knows no ids. |
| Carry on, what suits now, shuffle | Built. "Recently played" is not: the app keeps one place, not a history. |
| Surahs under juz headings, juz, passages | Built. |
| Hifz: today's portions on repeat | Built, one portion at a time. "All of today's revision" as one item is not: `playRange` plays one range. |
| Reciters, chosen first, downloaded marked | Built. Choosing one restarts the listen where it is, in that voice. |
| Completion on the surah being listened to | Built (`live.at`). |
| Voice: surahs, juz, passages, "…by <reciter>", a reciter alone, empty query | Built (`carSearch.ts`, `playCarQuery`). |
| The car's search box | Built, answered natively from an index in the tree (`CarCatalogue.search`). |
| Errors | Built for the one case there is: not downloaded and no connection. |
| Caller check | By package and uid. Signing certificates are not checked: the list would have to be Google's, typed from memory, and a wrong one locks the car out. What a spoofed caller could read is surah names and the listen's place. |
| The system's media controls (resume after the app has gone) | Built: SystemUI is given the one row to resume and nothing else. |
| Next-prayer row | Built, off by default (Settings > Devices > Android Auto). A clock time, not a countdown: the car reads a row once. Its times are lines that neither open nor play; whether a car draws such rows is not known. |
| Settings card | Built, 13 languages. |
| **Custom buttons on the playing screen** (repeat, ayah back/forward, speed, shuffle) | **Not built.** KotlinAudio owns the session's custom actions and rewrites them whenever the player's state changes; ours would be wiped. It needs the player's notification manager replaced, which is the "own Media3 player" project of section 8.1. Shuffle is a row instead. |
| **The queue as surahs** | **Not built**, same reason: the queue the car shows is KotlinAudio's, which is the ayahs. |
| The bar for ayah-by-ayah reciters (4.3) | Not decided: needs a head unit to see. |
| The reciter's name as a link | Not built: the metadata is KotlinAudio's. |
| Custom browse actions | Not built: not confirmed for Android Auto. |

**Phase 3 (Play): prepared, not submitted.** See `docs/android-auto-play-checklist.md`.
Submitting is a release and a form in the Play Console, and waits on the
head-unit run.

**Phase 4 (CarPlay) and phase 5 (cars with Google built in): not started.**
CarPlay's audio app needs Apple's entitlement on the developer account
before a build can be signed with it; a build with the entitlement and no
grant fails in Xcode Cloud, so nothing of it can sit on main. Phase 5 is a
separate build and listing.

**Run against a real car host (2026-12-11): the Android Automotive
emulator** (`mihrab_car`, API 36.1, its own media centre; the debug build
opts in to it). Android Auto proper could not be run on an emulator: the
Play image carries only a stub of it, which has to be updated from the Play
Store with a Google account.

- The car draws the tabs with their icons, the lists with their headings,
  the search button, the playing screen and the mini player.
- **A tap on a row with no activity of the app anywhere starts the listen**:
  the system logs "Background started FGS: Allowed" (the app is bound by
  the car's top app) and the player's service is in the foreground. This
  was the first open point of phase 0.
- Pause, play and next surah from the car's own buttons work.
- Found and fixed: a cold start slower than the widget's ten-second window
  had the player's setup refused, and the car waited for a session that
  never came. A connected car now holds that window open.
- Found and fixed: folders were drawn with made-up coloured tiles; they are
  a category list with an icon now.
- Seen, not fixed: the playing screen shows the title alone ("Al-Kahf · 1 /
  110"), no reciter and no artwork, though the tracks carry both; and the
  bar is the ayah's (4.3). Both are KotlinAudio's metadata, with the queue
  and the custom buttons.

**Next, in order:** the Desktop Head Unit run with the Pixel (the two open
points above); time a release build's cold connection; then Play.

**Since (2026-12-11): the player's own session, and two more rows.**

- The car's four gaps on the playing screen (buttons, a queue of surahs,
  the reciter and artwork, the surah's bar) are closed by the player on
  Media3, which is also the media browser where it is on:
  docs/media3-player-plan.md, section 7. On in every build.
- **All of today's revision**: the Hifz tab's first row when more than one
  portion is due. Every portion in order as one queue, round and round
  (`playRanges`); no repeats or rests, it is a listen through what is due.
- **Recently played**: under Tilawah, after shuffle: the last five things
  chosen from the car (a surah, a juz, a passage, a portion), newest first,
  kept on the phone (`src/car/carRecents.ts`). Not the controls among the
  rows, and nothing that was started on the phone.

Seen on the Automotive emulator with the beta build type (minified, no
Metro): a row tapped from a cold start plays; the playing screen has the
app's artwork. Both had looked wrong on the debug build, which loads its
JavaScript and its artwork from the Mac.

Still open, and not answerable from here: Android Auto itself and the
Assistant (a Google sign-in), the Hifz tab and the next-prayer row drawn
by a host (they need a plan with portions due, and the switch on), the
translations read by native speakers, Play's review, and a build for cars
with Google built in (phase 5: its own manifest, listing and review).

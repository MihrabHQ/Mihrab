# A player of our own on Media3 (Android)

Status (2026-12-25): done. The player of our own is the only one on Android, and the library's Android half is out.

Stages 1 to 5 were built by 2026-12-11 and on in every Android build from then;
the old library's Android half, the way back, left the tree on 2026-12-25.
Section 7 says what was checked and what was not. Decided: Google's Media3 (Apache-2.0), not another React
Native library.

**iPhone, iPad and the Mac** (25 December 2026): the same player, on
AVQueuePlayer — `ios/PrayerApp/MihrabPlayer.swift`, 23 calls and the same
events, behind the same `mihrabPlayer.ts`. It is in the build and switched off;
react-native-track-player still plays (`src/quran/audio/enginePlayer.ios.ts`
has the switch). An ayah's start and end are set on the item, so the timers of
`seams.ts` rest when it is on. `sh contract-tests/swift-player/run.sh` plays it
for real on a Mac: the joins, clips of a surah's file, the drill, a skip while
paused, a queue changed ahead, a missing file, a call, the lock screen's
fields. Heard on the simulator: al-Fatihah and on, with the app in the
background, streamed. Not yet: a phone in a pocket for an hour, Bluetooth, a
real call, CarPlay, the Mac. When it has been, the switch goes, and with it the
library, SwiftAudioEx, its patch and `seams.ts`'s timers.

## 1. Why

Tilawah on Android plays through `react-native-track-player` 4.1.2, which
is frozen (version 5 is commercially licensed), sits on ExoPlayer 2, and
keeps the media session to itself. What that costs today:

- In the car (docs/android-auto-plan.md §10): no repeat, ayah-step or speed
  buttons; a queue of ayahs where it should be surahs; a playing screen
  with no reciter and no artwork; a bar that restarts at every ayah.
- Everywhere: about 900 lines of patch on a library nobody will fix again,
  reaching into its private fields by name; the joins between ayahs cut
  from one surah file are a coroutine watching the clock.

Media3 is the library Android Auto's own documentation is written for, and
it does natively three things we currently fake: clipped items (an ayah
cut from a surah file), a library service that is the car's browser, and a
session whose buttons, queue and metadata are ours to set.

## 2. What it replaces, measured

The app touches the player in five files (`playback.ts`, `seams.ts`,
`PlaybackService.ts`, `useProgressWhileActive.ts`, `NowPlayingState.ts`)
and `index.js`, through this surface:

- **Calls (24):** setupPlayer, updateOptions, registerPlaybackService, add,
  remove, reset, play, pause, stop, seekTo, skip, skipToNext, setRate,
  getRate, setRepeatMode, getRepeatMode, getQueue, getTrack,
  getActiveTrack, getActiveTrackIndex, getProgress, getPlaybackState,
  addEventListener, and the `useProgress` hook.
- **Events (12):** PlaybackState, PlaybackActiveTrackChanged,
  PlaybackProgressUpdated, PlaybackQueueEnded, PlaybackError, RemotePlay,
  RemotePause, RemoteNext, RemotePrevious, RemoteSeek, RemoteStop,
  RemoteDuck.
- **A track:** id, url, title, artist, album, artwork, and Mihrab's own
  trimStart, trimEnd, clipEnd.

That is small enough to keep exactly. The new player presents the same
calls and events, so `playback.ts` (1,900 lines of listen logic, and its
tests) does not change.

## 3. Shape

```
playback.ts ──▶ audio/engine.ts ──┬─ iOS:     react-native-track-player (as now)
                                  └─ Android: MihrabPlayer (TurboModule)
                                                   │
                                     MihrabPlaybackService : MediaLibraryService
                                       ExoPlayer + cache · MediaLibrarySession
                                       ├─ notification, lock screen, headset
                                       └─ Android Auto: browse, search, play
```

- **`audio/engine.ts`**: one object with the surface of §2. iOS hands it
  to the current library untouched. Nothing else imports the library.
- **`MihrabPlayer`** (Kotlin TurboModule): thin calls onto a Media3
  controller; events sent to JavaScript under the names it already listens
  for.
- **`MihrabPlaybackService`**: a `MediaLibraryService`. ExoPlayer with a
  disk cache; each track a `MediaItem`, an ayah cut from a surah file as a
  `ClippingConfiguration` (no clock-watching); audio focus, becoming-noisy
  and the foreground service are the library's. The session is ours:
  - next and previous are handed to JavaScript, which moves by surah;
  - custom buttons: repeat, ayah back, ayah forward, speed, shuffle;
  - metadata: the surah as title, "Ayah n of N" and the reciter beneath,
    the artwork;
  - the car's browser (`CarCatalogue`) answers from its callbacks, so
    `MihrabMediaBrowserService` and every reflection into KotlinAudio go.
- **The queue and the bar as surahs**: the session is given a wrapped
  player whose timeline is the surahs of the listen and whose position is
  the place within the surah (ayah-by-ayah reciters: by ayah count; a
  whole-surah file: its real time). Last, because it is the one part with
  design risk.

## 4. Stages

Each ends with the app working and is checked on the API 37 emulator and
the Automotive emulator's media centre.

1. **The engine seam.** `audio/engine.ts`; every import of the library
   goes through it; iOS and Android both still on the current library. No
   behaviour change. Tests unchanged.
2. **The player.** Service, module, queue, clips, cache, rate, repeat,
   events; a build-time switch chooses the engine on Android. Debug builds
   only on the new one. The listen suite of tests runs against both.
3. **The session.** Remote buttons through JavaScript, custom buttons,
   metadata and artwork, start with the app closed (widget, car, headset),
   "continue playback" when the app is swiped away.
4. **The car moves in.** Browse, search and play-from-id/search from the
   library session; delete `MihrabMediaBrowserService` and the car part of
   the patch.
5. **Surah queue and bar.**
6. **Switch release builds over**, one beta release first. The patch
   shrinks to its iOS half. The Android half of the library can then be
   dropped from the build.

## 5. Risks

- **Parity nobody wrote down.** The listen engine has years of fixes in
  it (the joins, the widget's cold start, a refused foreground start, the
  emulator's stalled streams). Stage 2 ports each named note in the patch
  and `seams.ts`, and each has a test or an emulator check before stage 6.
- **F-Droid.** Media3 is AndroidX, Apache-2.0, no Play Services. Its
  compile-SDK floor has to pass `checkFdroidLibraries` at the SDK F-Droid
  builds with; checked in stage 2 before anything depends on it. Current
  stable is 1.11.1.
- **Two engines for a while.** iOS stays on the old library. The seam
  keeps that to one file; a Media3-like rewrite for iOS is not planned.
- **APK size and method count**: measured in stage 2.

## 6. What done looks like

- Tilawah on Android behaves as it does now, from the app, the widget, the
  notification, a headset and the car, with the app open or closed.
- In the car: the buttons, a queue of surahs, the reciter and artwork, a
  bar for the surah.
- No reflection into a library's private fields; the patch has no Android
  half.
- F-Droid build green; one beta release without a playback regression
  before stable.

## 7. Where it stands

Built, behind one switch (`res/values/player.xml`), on in every build since
2026-12-11:

- `player/MihrabPlaybackService.kt`: ExoPlayer with the stream cache, the
  queue, the joins, the events JavaScript hears.
- `player/MihrabSessionPlayer.kt`: what the session is shown: surahs as the
  queue, the surah's bar, next and previous by surah.
- `player/MihrabSession.kt`: who may connect, the car's rows and search
  (from `CarCatalogue`), "play this" handed to the app, the four buttons.
- `MihrabPlayerModule.kt` and `src/quran/audio/mihrabPlayer.ts`: the calls.

Differences from the plan as first written:

- **An ayah's end is a player message, not a clipped item.** Clipping the
  end would hide the file's length from the player, and the app checks
  that length against the measured one to notice a recording that changed
  at its source (`checkClipFile`). The start is clipped; the end is a
  message the player delivers at that position on its own clock.
- **The surah bar needs the surah's length.** Whole-surah recordings have
  it (the file is the surah). Ayah-by-ayah recitations have it where
  their files' lengths were measured: the eighteen recitations with edge
  tables, measured again on 2026-12-11 with lengths (`tools/recitation-edges`,
  format 3; every file read, the edges unchanged but for 1,245 of
  Husary's by 20 to 40 ms). The other ayah-by-ayah reciters have no table,
  and their bar is still the ayah's. A side effect that was always
  intended: a drill's rest for those eighteen is now as long as the ayah
  was recited, measured, where it was estimated from its words.
- **A refused foreground start does not pause.** The old player played on
  bound in that case, and a connected car is exactly it.
- **The car connects without waiting for JavaScript**: the session exists
  as soon as the service does (0.1 s cold, where the old path took 3.6 to
  7 s on the same emulator).

Checked on the API 37 emulator, debug build, with no sound device (so
nothing was listened to):

- play, pause, stop, play-by-id and a bare play through the session; next
  and previous surah; a continuous listen running from one surah into the
  next; ayah back and forward, speed and shuffle from the session's own
  buttons, with their icons following;
- an ayah-file reciter (joins by `trimEnd`) and a whole-surah one (clips):
  the surah's bar runs across ayahs, a drag on it lands in the right ayah;
- the notification card: artwork, title, reciter, the surah arrows, the
  bar, the ayah arrows;
- the app's own mini player following the new engine;
- the task swiped away: the listen carries on;
- a cold connection with the app closed.

And on the Android Automotive emulator, whose media centre is a real car
host: the tabs, rows and search button; the playing screen with the title,
reciter, surah arrows, an ayah back, and the rest under "more" (an ayah on,
shuffle, speed); the queue listing surahs (Maryam, Ta-Ha); the foreground
start allowed from a press in the car. The first row tapped after a cold
start opened the playing screen and did not play (the emulator's known
stalled first stream); play, and the next row tapped, did. The artwork was
the host's placeholder there, as before.

The beta build type (minified, no Metro, the switch on), started from the
Tilawah page with media keys for next, pause and play, then sent home:

- API 37, 31 and 29: plays, moves by surah, pauses, resumes, stays in the
  foreground behind the home screen.
- API 24: the stream fails with "Trust anchor for certification path not
  found": Android 7.0 does not know the certificate authority the audio
  host uses. Not the player's doing (the old one opens the same
  connection through the same trust store); downloaded audio was not
  tried there.
- The Automotive emulator: a row tapped from a cold start plays, and the
  playing screen has the app's artwork. Both had looked wrong on the debug
  build, which loads its JavaScript and artwork from the Mac.

With the switch on for release (2026-12-11), on the API 37 emulator:

- **The release APK itself** (F-Droid flavour, minified), installed over an
  older release: plays, moves by surah, pauses, resumes, stays in the
  foreground behind the home screen. The same on API 29. On the API 31
  emulator the release could not be installed over the copy there (signed
  with another key); the beta build type, the same code, ran there.
- **A drill with rests** (each ayah of Al-Ikhlas twice, a rest after each):
  every ayah and rest in turn, the surah's bar holding through a rest, the
  queue ending stopped.
- **A phone call**: ringing pauses the listen, and it carries on when the
  call ends. **Headphones pulled out** (the system's "becoming noisy"):
  pauses, and stays paused until play.
- **Screen off, unplugged, forced into deep Doze**, streaming: still
  advancing after six minutes (Al-Baqarah, ayah 6 to 20).
- **The Tilawah widget's task with the app closed**: play starts the listen
  from cold and the player goes to the foreground; next surah; pause.
  Started from adb as the widget's service, not by tapping a widget.

On the Pixel 10 Pro (2026-12-11, the release build of 1c7a4041): listened
to from the Tilawah page and the Quran reader by the maintainer, and
working well.

Not yet tried on a phone: a call or a navigation prompt interrupting,
headphones pulled out, a widget tapped on a home screen with the app
closed, a drill with rests, a long listen with the screen off, and
Android Auto itself.

Done on 25 December 2026, a release after the switch: the old library's
Android half, its patch, `MihrabMediaBrowserService` and the two booleans are
gone, and the player's words (`playerTypes.ts`) are our own. iPhone and the
Mac still play through the library.

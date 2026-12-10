# A player of our own on Media3 (Android)

Status: stage 1 (the engine seam) done 2026-12-11; the rest is plan. Decided: Google's Media3
(Apache-2.0), not another React Native library.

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

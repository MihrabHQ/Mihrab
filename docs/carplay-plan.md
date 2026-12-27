# Mihrab on CarPlay

Status (2026-12-11): waiting. Built and signed with the entitlement; no device or car has seen it.

Status (2026-12-11): Part A (no entitlement) is built. Part B (the app in
the car) is built, and Apple granted the CarPlay audio entitlement the same
day (request 554MWGW29X): the app is signed with it in every build. It has
run in the Simulator only; no device or car has seen it. Section 6 says what
was checked. The App ID `com.hassan.prayerapp` has the capability "CarPlay
Audio App (CarPlay framework)" switched on (2026-12-11), which is what lets
a profile authorise the entitlement. Saving that invalidated the App ID's
existing profiles: Xcode Cloud makes its own again, and the local archive
route needs new ones on the Mac. No signed device build has been made since.

The Android half is docs/android-auto-plan.md; this is the same feature for
the same person in another car, and it shares the catalogue and the code
that plays.

## 1. What CarPlay gives an app like this

Three different things, with different conditions.

1. **The system's Now Playing screen.** Any app playing audio is shown in
   CarPlay's Now Playing with its title, artwork and transport. Mihrab has
   had this since it could play: the surah, the reciter, and next and
   previous by surah. Nothing to build, no entitlement.

2. **Live Activities and widgets on the Dashboard (iOS 26).** A Live
   Activity that starts on the phone shows on CarPlay's Dashboard by
   itself, and small widgets can be placed beside it. No entitlement, and
   no CarPlay app needed. CarPlay draws a Live Activity in the SMALL
   activity family, the one the watch's Smart Stack uses; an activity that
   has no small view is drawn from its Dynamic Island's two compact
   halves.

3. **A CarPlay app**: Mihrab's icon on the car's home screen, opening to
   lists the driver can browse and play from. This needs Apple's **CarPlay
   audio app entitlement** (`com.apple.developer.carplay-audio`),
   requested at developer.apple.com/contact/carplay and granted per team
   after review. Without it the app cannot be signed for a device or for
   TestFlight with a CarPlay scene that connects. The Simulator does not
   check, which is what lets it be built first.

## 2. Part A: the next prayer on the Dashboard (built)

The prayer countdown Live Activity now has a small family
(`ios/MihrabLiveActivity/PrayerLiveActivityWidget.swift`,
`SmallLiveActivityView`): the prayer's name, its time, and the countdown.
Before, a car would have drawn the Dynamic Island's fallback: a moon and a
countdown, with no word of which prayer it counts down to.

- iOS 18 and later (the small family's API); older systems are unchanged.
- It is also what an Apple Watch's Smart Stack shows for the activity.
- System fonts and the system's primary and secondary colours, as Apple
  asks of anything drawn in a car; the countdown alone is in the accent.
- Nothing is interactive there, and nothing needs to be.

The home-screen widgets were not changed. The small ones (prayer times,
Hijri date, reading, streak) are offered to CarPlay by the system as they
are; whether each reads well at the car's size has not been looked at.

## 3. Part B: the app in the car (built for the Simulator)

### The shape

```
JavaScript                              native (iOS)
carCatalogue.ts ── tree + live ───────▶ CarPlayStore ──▶ CarPlaySceneDelegate
   (the same two documents                (kept on disk)     tabs · lists · playing screen
    Android Auto is given)                                         │
carPlay.ts ◀── MihrabCarPlayRequest ◀──────────────────────────────┘
   playId  → carPlaybackTask   (as Android's car)
   control → tilawahWidgetTask (as the Tilawah widget)
```

- **One catalogue for both cars.** The tabs and rows are what
  `src/car/carCatalogue.ts` already builds: Tilawah (carry on, what suits
  the hour, shuffle, recently played), Quran (surahs, juz, passages), Hifz
  when revision is due, Reciter. On iOS it is written to
  `MihrabCarPlay.setCatalogue` and kept, so a car that connects before any
  JavaScript has run is drawn from the last one.
- **The car's screens are templates**, filled natively
  (`CarPlaySceneDelegate.swift`): a tab bar of lists; a folder opens a
  list; rows under one heading are a section; the row of the surah being
  listened to carries its progress. The system says how many rows and
  sections it will draw, and no more are sent.
- **A row pressed is the app's to answer.** It goes to JavaScript as a
  request and is done by `carPlaybackTask`, the code Android's car uses,
  so a listen started in either car is the same listen. The playing
  screen is then shown.
- **The playing screen is the system's**, fed by the player as the Lock
  Screen is. Four buttons are added to it: an ayah back, an ayah on,
  shuffle (lit when on) and speed. They run `tilawahWidgetTask`, the
  Tilawah widget's controls.
- **Started for the car, with no window.** iOS can launch the app with only
  the car's scene. A request that finds no JavaScript waits and the engine
  is started with no view (`AppDelegate.startEngineForCar`, as for a
  background move); JavaScript takes what is waiting when it starts.
- **A listen that cannot start** (not downloaded, no connection) is said
  in the car as an alert, in the app's language.
- Nothing plays because a car connected.

### Where it is switched on

- `Info.plist` has a second scene manifest for the iPhone
  (`UIApplicationSceneManifest~iphone`): the window scene as before, and
  the car's scene. The iPad and the Mac keep the one manifest they had.
- The entitlement is in `PrayerApp.entitlements`, which every build of the
  app is signed with. (Until Apple granted it, it was in a file of its own
  that only the Simulator's Debug builds used.) The widget, the Live
  Activity and the Mac's `Catalyst*.entitlements` do not have it.
- `ruby scripts/add-ios-carplay.rb` puts the files in the project; it can
  be run again.

## 4. What only Apple or the maintainer can do

1. **Request the entitlement**: developer.apple.com/contact/carplay, as an
   audio app. It asks about the organisation and the app and requires
   agreeing to the CarPlay Entitlement Addendum.
2. Granted 2026-12-11. The key is in `PrayerApp.entitlements` and the
   Simulator-only file and its build setting are gone. The capability is on the App ID
   (see Status). Xcode
   Cloud's automatic signing then picks it up; the local archive route
   signs against profiles already on the Mac, which have to be made again.
3. CarPlay apps have their own App Review guidelines (the CarPlay App
   Programming Guide): no sign-in or set-up in the car, lists not used for
   anything but browsing, the app working with the phone locked.
4. A real car, or the CarPlay Simulator app from Apple's "Additional Tools
   for Xcode" (a download behind an Apple ID), which is also the only
   place the Dashboard's Live Activity and widgets can be seen.

## 5. Not built yet

- **Siri**: "play Surah Yasin in Mihrab". That is SiriKit's media intents
  (`INPlayMediaIntent`), an extension of its own; the car's search and
  voice on Android map onto it, and `carSearch.ts` already turns words
  into something to play.
- **Up next**: the playing screen's queue button, listing the surahs to
  come.
- **Artwork on rows**, and the reciters' rows marked as downloaded.
- The CarPlay settings card (Android has one under Settings › Devices).
- The widgets looked at in a car.

## 6. What was checked

On the iPhone 17 Simulator (iOS 26.4), Debug build, the Simulator's own
CarPlay display (I/O › External Displays › CarPlay), the app in Arabic:

- Mihrab is on the car's home screen and opens to its four tabs (Tilawah,
  Quran, Hifz, Reciter) in the app's language, with the Carry on row and
  the "Suggested" section under it.
- A row pressed starts the listen; the Carry on row then reads where it is
  ("Al-Fatihah · Ayah 4 of 7") and moves with it.
- The playing screen: the title and reciter, the surah arrows, the bar, and
  the four buttons. Shuffle and pause were pressed there.
- **Started for the car**: with the app not opened on the phone, the lists
  are drawn from the kept catalogue, and Al-Kahf pressed there starts the
  engine with no window, plays, and shows the playing screen.
- The first version went back to the first tab and off the playing screen
  a moment after a row was pressed (the tree is written again when a
  listen starts, and the tabs were made again for it). The lists are now
  refilled in place.

And the other way round, while the entitlement was the Simulator's Debug
builds' alone: the **Release** build for the Simulator, not signed with it,
opened on the phone as it always did and was NOT on the car's home screen.
A build without the entitlement never shows the car its scene.

The Live Activity's small family compiles and type-checks; it has not
been SEEN: the Simulator's CarPlay display does not show the Dashboard's
Live Activities, and Apple's CarPlay Simulator app is a download behind an
Apple ID.

Not checked: a real car; a device (it cannot be signed for one yet); the
iPad and the Mac builds after the second scene manifest; a release build
uploaded to App Store Connect with the car's scene declared and no
entitlement; a listen that cannot start (the alert); a folder opened
(surahs, juz); the reciters tab; long lists against the car's limits;
English and the other languages; the title and reciter lines, which
overlapped on the Simulator's small display.

# Android Auto: before Google Play

What has to be true before the Play listing is opted in to Android Auto,
against Google's car quality list for media apps. "Code" is held by a test
or by how the thing is built; "head unit" needs Google's Desktop Head Unit
and a phone with Android Auto; "car" needs a real one.

| ID | Rule | State |
|---|---|---|
| PC-1 | Nothing outside the app type | Media only, with the next-prayer row off by default. Leave it off in the build that is reviewed. |
| EP-1 | Works as described | Head unit. |
| EP-2 | Restores state on relaunch | Code: the listen's place is kept (`listenProgress`); Carry on reads it cold. Checked on the emulator. |
| MA-1 | No autoplay | Code: connecting only prepares (`carSessionJoint.test.ts`). Checked: state "none" after a cold connection. |
| VC-1 | Voice commands | Code: play-from-search, empty query included. Whether the Assistant routes "…on Mihrab" here, and how it hears Arabic names: head unit, per language. |
| DR-1 | Buttons answer within 2 s | Head unit. Pause, next and previous are the lock screen's own path. |
| DR-2 | Launch within 10 s | 3.6 to 7 s on a debug build from a dead app. Time a release build on a mid-range phone. |
| DR-3 | Content within 10 s | The tree is read from disk: immediate. A cold play boots JavaScript: time it. |
| IU-1, SA-1, ST-1 | One still image, nothing animated, no scrolling text | By construction: the car draws everything. There is no artwork at all yet; add one still image for the playing screen. |
| VD-1..3 | Icon contrast, white tintable icons | Four white vector icons (`ic_car_*`). Head unit, day and night. |
| AD-1, NA-1, IN-1 | No ads, no ad notifications | None exist. |
| GB-1 | Disabled controls do nothing | Head unit. |

Before submitting:

1. The head-unit run: a press in the car starts playback with the app
   closed; the token survives the player being made again.
2. Google's Media Controller Test app, "verify" mode, against the debug
   build (it is on the debug allowlist: `MihrabMediaBrowserService.TOOLS`).
3. One real drive: wireless and wired, a reconnect mid-surah, a phone call.
4. Play Console: Release > Setup > Advanced settings > Form factors > add
   Android Auto, and accept the terms. The release notes say what it is.
5. The F-Droid listing and README say "Unknown sources".

# Libraries on their way out

What the app has code of its own for and still carries the library beside.

| Library | Its own code | State |
|---|---|---|
| react-native-track-player | `MihrabPlaybackService.kt`, `MihrabPlayer.swift` | gone, 2026-12-26 |
| Notifee's native engine | `OwnAlerts.kt`, `OwnAlerts.swift` | gone, 2026-12-26 |
| AsyncStorage | MMKV (`src/storage/appStorage.ts`): everything since 2.44, the tables since the release after 2.47 | two releases after the tables' move |

A library goes when what replaces it is verified. Waiting is only worth
something where a version in between has work to do: AsyncStorage, whose reader
moves what an older version kept.

**What stays of them, and why.**
- `desktop/web/shims/player.js`, `seams.ts` and the parts of `playback.ts` that
  ask `joinsInPlayer`: the browser, Windows and Linux play through them.
- `src/native/notifee/`: the types, and the checking and filling in of what the
  app asks.
- `app.notifee.core.NotificationAlarmReceiver` and `LibraryAlerts.kt`: an app
  updated from 2.47 or before has alarms set that name the one and alerts in the
  table the other reads. A version can be skipped by any number, so both stay.
  Verified on an Android 12 emulator: 2.47.0 with its alerts waiting, updated and
  not opened; the alerts were moved over, rang, and rang after a restart, also
  with the app's own rewriting of them after an update switched off.

**AsyncStorage.** What is left of it is the reader of what an older version kept
(`appStorage.ts`, `move` and `getTable`), and the store itself in the browser, on
Windows and Linux and under Jest. When it goes: four functions over
`localStorage` for the web (the package keeps the same keys there, as they are),
a stand-in for Jest, `RKStorage` out of the two backup rules and its file deleted
once. A reader who then comes from before 2.44 starts afresh: say so in the
release's notes, or keep a reader of the file. AsyncStorage 3 is not needed.

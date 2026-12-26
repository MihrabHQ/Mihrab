# Libraries on their way out

What the app has code of its own for and still carries the library beside, and
what has to have happened before the library goes. "Released" is a version in
the stores, not a build on a test channel.

| Library | Its own code | First released in | Goes |
|---|---|---|---|
| react-native-track-player | `MihrabPlayer.swift` (Android's library half is out already) | the release after 2.47 | the release after that, if the player has given no trouble on iPhone and Mac |
| Notifee, in the tree | `OwnAlerts.kt`, `OwnAlerts.swift` | the release after 2.47 | not before two releases, and with the two things below in place |
| AsyncStorage | MMKV (`src/storage/appStorage.ts`): everything since 2.44, the tables since the release after 2.47 | | two releases after the tables' move |

**Track-player.** The switch back (`-MihrabOwnPlayer NO`) is a developer's, so
what is kept is only an easy way for us to go back in one release. With it go
`enginePlayer.ios.ts`'s choice, the patch and `react-native.config.js`'s entry.
`seams.ts` and the parts of `playback.ts` that ask `joinsInPlayer` STAY: the
browser, Windows and Linux play through them (`desktop/web/shims/track-player.js`).

**Notifee.** The alerts are prayer times: this one is last. A reader who comes
from 2.47 or before straight to a version without it has alerts waiting in the
library's database and alarms that name its receivers. An alarm whose receiver
is gone rings nothing, and until the app has written its own (at the update's
broadcast, or when it is opened) there would be no adhan. So its removal keeps:
1. the receivers under the names an installed app's alarms point at, leading to
   `OwnAlerts` as `OwnEngine.java` has them do now;
2. a reader of the library's table of waiting alerts (`OwnAlerts.install`),
   over plain SQLite in place of Room.

**AsyncStorage.** What is left of it is the reader of what an older version kept
(`appStorage.ts`, `move` and `getTable`), and the store itself in the browser, on
Windows and Linux and under Jest. When it goes: four functions over
`localStorage` for the web (the package keeps the same keys there, as they are),
a stand-in for Jest, `RKStorage` out of the two backup rules and its file deleted
once. A reader who then comes from before 2.44 starts afresh: say so in the
release's notes, or keep a reader of the file. AsyncStorage 3 is not needed.

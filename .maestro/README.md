# Six flows on a phone

[Maestro](https://maestro.mobile.dev) taps through the built app the way a
person does. Every night on an Android emulator (`.github/workflows/nightly.yml`),
and by hand:

```sh
npm run e2e                                      # all six, on the one device there is
maestro test .maestro/flows/5-an-alert.yaml      # one
```

| Flow | What has to work |
|---|---|
| 1 First run | the welcome, a place by its coordinates, Today with its times, and no welcome the second time |
| 2 Today to the month | the month's table, a month ahead, and back to this one |
| 3 Open the Quran | the list, al-Fatihah verse by verse to its end, with nothing downloaded |
| 4 An ayah's sheet | it opens on the ayah that was tapped, and closes |
| 5 An alert | Dhuhr made silent from its row, and still silent after the app was closed |
| 6 In Arabic | the way through 1, 2 and 4 again, right to left |

**They clear the app's data.** Every flow starts as a fresh install
(`parts/fresh.yaml`), so that one does not lean on another: never run them on a
phone somebody uses.

Things are found by a fixed name (`testID`: `tab-quran`, `today-month`,
`alert-Dhuhr`, `surah-1`, `ayah-2`, …), which is the same in every language.
Such a name is not changed without its flow. Words are looked at only where the
words are what is being checked. Today's sky never stands still, so a tap there
says how long to wait for it (`waitToSettleTimeoutMs`). A wait has a minute:
it ends when the thing is there, and GitHub's machine is some nights three
times as slow as on others.

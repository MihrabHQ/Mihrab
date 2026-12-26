# The methods on the native side

`android/app/src/main/java/mihrab/methods` and `ios/Methods` are mihrab-methods'
own Kotlin and Swift, copied by `scripts/sync-methods.ts` like the TypeScript
the app computes with. They are there for a phone whose app has not been opened
until the days it left have run out: the alerts of the days after are made by
them (`FurtherAlerts.kt`, `FurtherAlerts.swift`), and the prayer widget's days
(`FurtherDays.kt`, `FurtherDays.swift`), and every phone proves the
method against the app's last ten days before it believes it.

- On every push `scripts/contract-test-native.sh` holds both to `vectors.json`,
  mihrab-methods' sample, with the correction lists the app bundles.
- Before an authority goes on the list, every listed place and every certified
  day is compared, and `compared.json` says what was found:

```sh
npx tsx contract-tests/native-methods/all-days.mts ../mihrab-methods /tmp/days norway
MIHRAB_NATIVE_DAYS=/tmp/days scripts/contract-test-native.sh
```

- And as the app itself computes them, by its routing, with its lists and for
  both Asrs, given what it hands the native side (`src/providers/nativeDays.ts`):

```sh
contract-tests/native-methods/as-the-app.sh /tmp/days /tmp/app-days
```

An authority is on the list (`NativeDays.kt`, `NativeDays.swift`,
`NATIVE_DAYS`) only at 0 differences in all of these, at the revision that was
compared (`__tests__/nativeDays.test.ts`).

# The methods on the native side

`android/app/src/main/java/mihrab/methods` and `ios/Methods` are mihrab-methods'
own Kotlin and Swift, copied by `scripts/sync-methods.js` like the TypeScript
the app computes with. They are there for a phone whose app has not been opened
until the days it left have run out. **No authority is answered by them yet**:
the list in `NativeDays.kt` and `NativeDays.swift` is empty.

- On every push `scripts/contract-test-native.sh` holds both to `vectors.json`,
  mihrab-methods' sample, with the correction lists the app bundles.
- Before an authority goes on the list, every listed place and every certified
  day is compared, and `compared.json` says what was found:

```sh
npx tsx contract-tests/native-methods/all-days.mts ../mihrab-methods /tmp/days norway
MIHRAB_NATIVE_DAYS=/tmp/days scripts/contract-test-native.sh
```

An authority may be listed only at 0 differences in both, at the revision that
was compared (`__tests__/nativeDays.test.ts`).

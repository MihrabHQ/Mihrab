#!/usr/bin/env bash
# Run the widget contract fixtures through the Swift and Kotlin readers.
#
#   scripts/contract-test-native.sh          # both
#   scripts/contract-test-native.sh swift    # ios/Contract, with plain swiftc
#   scripts/contract-test-native.sh swift-linux  # the part of it that needs no Mac (CI)
#   scripts/contract-test-native.sh kotlin   # android/…/contract, on the JVM
#
# contract-tests/fixtures.json holds the answers the app's own TypeScript
# gives (`npm run contract-fixtures`); each platform must give the same.
# Neither half needs an Xcode project, an emulator or the Android build:
# the contract code depends on Foundation and org.json and nothing else.
set -euo pipefail
cd "$(dirname "$0")/.."

which="${1:-all}"

# What needs only Foundation, and gives on Linux's what it gives on Apple's.
# Not here, and run on a Mac (native.yml, `swift` below): the Tilawah card
# (AppIntents); the links' guard (Security); the scoring of a recitation (its last digits differ); the
# alerts and the widgets (Apple's own frameworks); and the alerts of days the
# app has not made, whose clock is the machine's own (Linux's had Morocco an
# hour ahead still, in December 2026).
if [[ "$which" == swift-linux ]]; then
  out="$(mktemp -d)"
  trap 'rm -rf "$out"' EXIT
  contract=()
  for f in ios/Contract/*.swift; do case "$f" in */TilawahCard.swift|*/LinkGuard.swift) ;; *) contract+=("$f") ;; esac; done
  swiftc -O -o "$out/contract-test" "${contract[@]}" \
    contract-tests/swift/Registry.generated.swift contract-tests/swift/main.swift
  "$out/contract-test" contract-tests/fixtures.json
  swiftc -O -o "$out/recite-fbank-test" ios/PrayerApp/ReciteFbank.swift contract-tests/swift-recite/main.swift
  "$out/recite-fbank-test" __tests__/fixtures/recite/fbank.json
  swiftc -O -o "$out/alert-plan-test" ios/Contract/AlertPlanChoice.swift contract-tests/swift-alert-plan/main.swift
  "$out/alert-plan-test" contract-tests/alert-plan.json
  swiftc -O -o "$out/native-methods-test" ios/Methods/*.swift ios/Methods/NativeDays/*.swift contract-tests/swift-native-methods/main.swift
  "$out/native-methods-test" .
  sh ios/CompassTests/run.sh
fi

if [[ "$which" == all || "$which" == swift ]]; then
  out="$(mktemp -d)"
  trap 'rm -rf "$out"' EXIT
  swiftc -O -o "$out/contract-test" \
    ios/Contract/*.swift \
    contract-tests/swift/Registry.generated.swift \
    contract-tests/swift/main.swift
  "$out/contract-test" contract-tests/fixtures.json
  # The recitation model's features (ios/PrayerApp/ReciteFbank.swift) against
  # the Python's, as contract-tests/kotlin checks the Kotlin.
  swiftc -O -o "$out/recite-fbank-test" \
    ios/PrayerApp/ReciteFbank.swift \
    contract-tests/swift-recite/main.swift
  "$out/recite-fbank-test" __tests__/fixtures/recite/fbank.json
  # The window scored against the expected words, as forced.ts scores it.
  swiftc -O -o "$out/recite-forced-test" \
    ios/PrayerApp/ReciteForced.swift \
    contract-tests/swift-recite-forced/main.swift
  mkdir "$out/hops"
  gunzip -c __tests__/fixtures/recite/forced.json.gz > "$out/forced.json"
  for f in __tests__/fixtures/recite/hops/*.json.gz; do gunzip -c "$f" > "$out/hops/$(basename "$f" .gz)"; done
  "$out/recite-forced-test" "$out/forced.json" "$out/hops"
  # Which of the alerts made ahead an iPhone registers now, against the same
  # cases as src/notifications/alertPlan.ts.
  swiftc -O -o "$out/alert-plan-test" \
    ios/Contract/AlertPlanChoice.swift \
    contract-tests/swift-alert-plan/main.swift
  "$out/alert-plan-test" contract-tests/alert-plan.json
  # The calculation methods, with the app's lists, against mihrab-methods' sample.
  swiftc -O -o "$out/native-methods-test" \
    ios/Methods/*.swift ios/Methods/NativeDays/*.swift \
    contract-tests/swift-native-methods/main.swift
  # shellcheck disable=SC2086
  "$out/native-methods-test" . ${MIHRAB_NATIVE_DAYS:-}
  # The alerts of days the app has not made.
  swiftc -O -o "$out/further-test" ios/Methods/*.swift ios/Methods/NativeDays/*.swift contract-tests/swift-further/main.swift
  "$out/further-test" contract-tests/alerts/further.json
  swiftc -O -o "$out/further-days-test" ios/Contract/*.swift ios/Methods/*.swift ios/Methods/NativeDays/*.swift ios/Methods/WidgetDays/*.swift contract-tests/swift-further-days/main.swift
  "$out/further-days-test" contract-tests/alerts/further-days.json
  # The alerts, made by the library and by our own code.
  sh contract-tests/swift-alerts/run.sh
  # What the widgets show and when, by the extension's own code.
  sh contract-tests/swift-widgets/run.sh 2> "$out/widgets.log" || { cat "$out/widgets.log" >&2; exit 1; }
fi

if [[ "$which" == all || "$which" == kotlin ]]; then
  ./android/gradlew -p contract-tests/kotlin test --console=plain
  echo "widget contract (Kotlin): tests passed"
fi

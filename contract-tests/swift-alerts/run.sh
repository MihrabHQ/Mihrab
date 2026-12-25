#!/bin/sh
# The iPhone's alerts by the library and by our own code (main.swift says what).
set -e
cd "$(dirname "$0")/../.."
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
sdk="$(xcrun --sdk macosx --show-sdk-path)"
target="$(uname -m)-apple-ios17.0-macabi"
frameworks="$sdk/System/iOSSupport/System/Library/Frameworks"
for f in ios/Alerts/NotifeeCore/*.m; do
  xcrun clang -c -w -fobjc-arc -fmodules -target "$target" -isysroot "$sdk" -iframework "$frameworks" -Iios/Alerts/NotifeeCore "$f" -o "$out/$(basename "$f").o"
done
swiftc -target "$target" -sdk "$sdk" -Fsystem "$frameworks" -I "$sdk/System/iOSSupport/usr/lib/swift" -L "$sdk/System/iOSSupport/usr/lib/swift" \
  -Xcc -Iios/Alerts/NotifeeCore -import-objc-header contract-tests/swift-alerts/bridge.h -framework UserNotifications -framework UIKit -framework Intents \
  -o "$out/alerts-test" ios/PrayerApp/OwnAlerts.swift ios/PrayerApp/OwnAlertsCenter.swift contract-tests/swift-alerts/main.swift "$out"/*.o
"$out/alerts-test" contract-tests/alerts/posted-ios.json

#!/bin/sh
# The iPhone's alerts (main.swift says what is held of them).
set -e
cd "$(dirname "$0")/../.."
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
sdk="$(xcrun --sdk macosx --show-sdk-path)"
target="$(uname -m)-apple-ios17.0-macabi"
frameworks="$sdk/System/iOSSupport/System/Library/Frameworks"
swiftc -target "$target" -sdk "$sdk" -Fsystem "$frameworks" -I "$sdk/System/iOSSupport/usr/lib/swift" -L "$sdk/System/iOSSupport/usr/lib/swift" \
  -framework UserNotifications -framework UIKit \
  -o "$out/alerts-test" ios/PrayerApp/OwnAlerts.swift ios/PrayerApp/OwnAlertsCenter.swift contract-tests/swift-alerts/main.swift
"$out/alerts-test" contract-tests/alerts/posted-ios.json

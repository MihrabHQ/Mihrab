#!/bin/sh
# The iPhone's and the Mac's widgets, asked for their timelines (main.swift
# says what of). The whole extension is compiled as the Mac's, but for the one
# line that makes a program of it.
set -e
cd "$(dirname "$0")/../.."
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
sdk="$(xcrun --sdk macosx --show-sdk-path)"
target="$(uname -m)-apple-ios17.0-macabi"
for f in ios/PrayerWidgetExtension/*.swift; do
  sed 's/^@main$//' "$f" > "$out/$(basename "$f")"
done
swiftc -target "$target" -sdk "$sdk" -Fsystem "$sdk/System/iOSSupport/System/Library/Frameworks" \
  -I "$sdk/System/iOSSupport/usr/lib/swift" -L "$sdk/System/iOSSupport/usr/lib/swift" -o "$out/widget-test" \
  ios/Contract/*.swift ios/Methods/*.swift ios/Methods/NativeDays/*.swift ios/Methods/WidgetDays/*.swift "$out"/*.swift contract-tests/swift-widgets/main.swift
TZ=Europe/Stockholm "$out/widget-test" contract-tests/alerts/further-days.json

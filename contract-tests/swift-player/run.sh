#!/bin/sh
# The iPhone's and the Mac's own player, played for real (main.swift says what).
set -e
cd "$(dirname "$0")/../.."
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
sdk="$(xcrun --sdk macosx --show-sdk-path)"
target="$(uname -m)-apple-ios17.0-macabi"
flags="-target $target -sdk $sdk -Fsystem $sdk/System/iOSSupport/System/Library/Frameworks -I $sdk/System/iOSSupport/usr/lib/swift -L $sdk/System/iOSSupport/usr/lib/swift"
# shellcheck disable=SC2086
swiftc $flags -emit-module -emit-library -module-name React -o "$out/libReact.dylib" -emit-module-path "$out/React.swiftmodule" contract-tests/swift-player/React.swift
# shellcheck disable=SC2086
swiftc $flags -I "$out" -L "$out" -lReact -Xlinker -rpath -Xlinker "$out" -o "$out/player-test" \
  ios/PrayerApp/MihrabPlayer.swift contract-tests/swift-player/main.swift
"$out/player-test"

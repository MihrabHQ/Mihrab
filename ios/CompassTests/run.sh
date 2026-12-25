#!/bin/sh
# The iOS compass's arithmetic (magnetic declination, which heading to
# believe, how far to trust it), compiled with plain swiftc and run on this
# machine, a Mac or not. No simulator: a simulator has no compass anyway.
#
#   ios/CompassTests/run.sh
set -e
here=$(cd "$(dirname "$0")" && pwd)
out=$(mktemp -d)
swiftc -O -o "$out/compasstest" \
  "$here/../PrayerApp/MagneticDeclination.swift" \
  "$here/../PrayerApp/CompassReading.swift" \
  "$here/main.swift"
"$out/compasstest"

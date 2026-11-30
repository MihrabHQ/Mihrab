#!/bin/sh
# Keep what turns a crash report's stack back into files and lines.
#
# A report a user emails (src/crash/crashReport.ts) carries a release
# build's stack: positions in the Hermes bundle, and for native frames
# outside our own package the names R8 shortened. The two maps that undo
# that are written by every release build under android/app/build — and
# overwritten by the next one. This copies them, gzipped, to
#
#   release-maps/<versionName>-<versionCode>/<flavor>.bundle.map.gz
#   release-maps/<versionName>-<versionCode>/<flavor>.mapping.txt.gz
#
# which is not in git (some tens of megabytes a release) and is what
# scripts/symbolicate-crash.js reads. Run by scripts/release.sh after the
# Android builds; safe to run again, and by hand after any release build.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
GRADLE="$ROOT/android/app/build.gradle"
NAME=$(sed -n 's/^[[:space:]]*versionName[[:space:]]*"\(.*\)".*/\1/p' "$GRADLE" | head -1)
CODE=$(sed -n 's/^[[:space:]]*versionCode[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$GRADLE" | head -1)
[ -n "$NAME" ] && [ -n "$CODE" ] || { echo "keep-release-maps: could not read the version from build.gradle" >&2; exit 1; }
OUT="$ROOT/release-maps/$NAME-$CODE"
mkdir -p "$OUT"
kept=0
for flavor in play github fdroid; do
  map="$ROOT/android/app/build/generated/sourcemaps/react/${flavor}Release/index.android.bundle.map"
  r8="$ROOT/android/app/build/outputs/mapping/${flavor}Release/mapping.txt"
  if [ -f "$map" ]; then gzip -c "$map" > "$OUT/$flavor.bundle.map.gz"; kept=$((kept + 1)); fi
  if [ -f "$r8" ]; then gzip -c "$r8" > "$OUT/$flavor.mapping.txt.gz"; kept=$((kept + 1)); fi
done
[ "$kept" -gt 0 ] || { echo "keep-release-maps: no maps under android/app/build — build a release first" >&2; exit 1; }
echo "kept $kept maps in release-maps/$NAME-$CODE"

#!/bin/bash
# Post-release verification gate — a release is NOT done until this passes.
#
#   ./scripts/verify-release.sh v2.7.39
#
# Guards against the failure modes we've hit live:
#   • retagging silently converts the GitHub release to a DRAFT and every
#     asset URL starts returning 404, breaking `brew install` (v2.7.39)
#   • cask version/sha256 drifting from the actually-published zip
#   • a missing asset (APK or Catalyst zip) on the release
#   • the wrong APK on the release — Obtainium installs whatever is there
#
# Run it at the end of EVERY release cut, and again after ANY retag or
# release edit. Exits non-zero with a ✗ line on the first failure.
set -uo pipefail

TAG="${1:?usage: verify-release.sh vX.Y.Z}"

# The checks are scripts/release/verify.ts.
if ! node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 6) ? 0 : 1)' 2>/dev/null; then
  echo "✗ the release tool needs Node 22.6 or later and this is $(node --version 2>/dev/null || echo 'no Node')" >&2
  exit 1
fi
exec node --experimental-strip-types --no-warnings \
  "$(dirname "$0")/release/main.ts" verify "$TAG" --self "$0"

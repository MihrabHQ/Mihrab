#!/bin/bash
# Build the Mac Catalyst .app and zip it for GitHub-release / Homebrew
# distribution (Path B — docs/release/path-a-ipad-mac.md covers Path A).
#
# Usage:
#   ./scripts/build-catalyst.sh                       # finds your Developer ID
#   SIGN_IDENTITY="Developer ID Application: …" \
#     ./scripts/build-catalyst.sh                     # or name it yourself
#   SIGN_IDENTITY=- ./scripts/build-catalyst.sh       # ad-hoc, NOT shippable
#
# Notarization is part of this script, not a note at the top of it. See
# "NOTARIZE, STAPLE, AND PROVE IT" near the end for why. Credentials come
# from the `mihrab` notarytool keychain profile, or from
# ~/.config/mihrab/asc.json; `NOTARY_PROFILE=` names a different one.
#   SKIP_NOTARIZE=1 ./scripts/build-catalyst.sh   # local only, unshippable
#
# ── AD-HOC IS NOT "THE SAME BUILD WITHOUT NOTARIZATION" ───────────────
#
# This file used to default to ad-hoc and say the cask "works either way;
# notarization only affects Gatekeeper friction". Both halves were wrong,
# and 2.11.0 shipped to macOS because of it.
#
# An ad-hoc signature carries no team identifier, and codesign will not
# apply entitlements without one. So the app gets NO App Group — which is
# where the widget payload lives — and cannot host its WidgetKit extension
# at all. The shipped 2.11.0 had no widgets in the gallery, wrote no
# payload, and could not read the Keychain items its Developer ID-signed
# predecessor had created, so it silently generated a NEW sync identity and
# orphaned the old device's file in everyone's shared folder. One missing
# environment variable, three separate user-visible failures.
#
# The App Group gate below would have caught it. It did not run, because it
# was written as `if [ "$SIGN_IDENTITY" != "-" ]` — a check that switches
# itself off in exactly the case that needs it. So: the identity is now
# found automatically, an ad-hoc build has to be asked for by name, and the
# entitlements are asserted on the built bundle rather than inferred from
# what we intended to sign with.
#
# Output: ios/build/catalyst-dist/Mihrab-macOS-<version>.zip (+ sha256).
#
# The work is scripts/release/catalyst.ts; a release calls it itself.
set -uo pipefail
if ! node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 6) ? 0 : 1)' 2>/dev/null; then
  echo "✗ the release tool needs Node 22.6 or later and this is $(node --version 2>/dev/null || echo 'no Node')" >&2
  exit 1
fi
exec node --experimental-strip-types --no-warnings \
  "$(dirname "$0")/release/main.ts" catalyst "$@"
